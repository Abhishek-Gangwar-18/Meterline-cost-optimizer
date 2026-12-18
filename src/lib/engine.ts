import { MODELS, getModel } from "./models";
import { MIN_TIER, TIER_RANK, TIER_LABELS, TASK_LABELS, tierFor } from "./tiers";
import type {
  CostParts,
  LeverId,
  LeverOutcome,
  LineResult,
  Model,
  ModelOption,
  Report,
  WorkloadLine,
} from "./types";

/**
 * The cost engine.
 *
 * Everything here is deterministic arithmetic. No model calls, no sampling, no
 * LLM anywhere: a report is a pure function of the workload lines and the
 * price table, so two people entering the same workload get the same number
 * and every dollar can be traced to a published price.
 *
 * Lever order (see ARCHITECTURE.md for the reasoning):
 *   1. downgrade   - changes the model every later lever prices against
 *   2. caching     - priced on the target model's cache rates
 *   3. batch       - discounts the post-cache cost of the batchable share
 *   4. routing     - splits traffic across two models, each already priced
 *   5. committed   - flat 20% off what is left
 *
 * Because each step is priced on the previous step's output, the lever
 * savings add up to exactly current - optimised. Nothing is counted twice.
 */

export const ASSUMPTIONS = {
  /** Meterline's committed-use discount, flat, as stated in the brief. */
  committedDiscount: 0.2,
  /** Share of traffic assumed simple enough to route to a smaller model. */
  routingEasyShare: 0.35,
  minutesPerMonth: 30 * 24 * 60,
  hoursPerMonth: 720,
  /** Savings above this make Meterline's committed capacity worth a call. */
  meterlineHighlightThreshold: 1000,
  /** Below this we say "you are already efficient" instead of inventing savings. */
  honestSavingsFloor: 50,
  maxLines: 12,
} as const;

const LEVER_LABELS: Record<LeverId, string> = {
  downgrade: "Model downgrade",
  caching: "Prompt caching",
  batch: "Batch pricing",
  routing: "Routing",
  committed: "Committed capacity (Meterline, -20%)",
};

export interface CostOptions {
  caching: boolean;
  batch: boolean;
}

/**
 * Monthly cost of running one workload line on one model.
 *
 * Caching maths: the repeated prefix is billed at the cache read price, the
 * rest of the input at the normal input price. When the provider charges for
 * cache writes (OpenAI, Anthropic) a prefix has to be rewritten every time its
 * cache window expires, so writes are capped by the number of cache windows in
 * a month - that is why caching can lose money at low request volumes.
 */
export function costOfLine(
  line: WorkloadLine,
  model: Model,
  opts: CostOptions,
): CostParts {
  const parts: CostParts = {
    input: 0,
    cacheRead: 0,
    cacheWrite: 0,
    cacheStorage: 0,
    output: 0,
    total: 0,
  };

  const batchable = Math.min(Math.max(line.batchableShare, 0), 1);
  const segments =
    opts.batch && model.batchDiscount > 0 && batchable > 0
      ? [
          { share: 1 - batchable, discounted: false },
          { share: batchable, discounted: true },
        ]
      : [{ share: 1, discounted: false }];

  const prefixShare = Math.min(Math.max(line.prefixShare, 0), 1);
  const prefixTokens = line.avgInputTokens * prefixShare;
  const freshTokens = line.avgInputTokens - prefixTokens;
  const cachingOn = opts.caching && model.cacheReadPerMTok !== null && prefixTokens > 0;

  for (const segment of segments) {
    const requests = line.requestsPerMonth * segment.share;
    if (requests <= 0) continue;
    const multiplier = segment.discounted ? 1 - model.batchDiscount : 1;

    let inputCost: number;
    let readCost = 0;
    let writeCost = 0;
    let storageCost = 0;

    if (cachingOn) {
      const readPrice = model.cacheReadPerMTok as number;
      let writes = 0;
      let reads = requests;

      if (model.cacheWritePerMTok !== null && model.cacheTtlMinutes !== null) {
        const windowsPerMonth = Math.floor(
          ASSUMPTIONS.minutesPerMonth / model.cacheTtlMinutes,
        );
        writes = Math.min(requests, windowsPerMonth);
        reads = requests - writes;
      }

      writeCost =
        (writes * prefixTokens * (model.cacheWritePerMTok ?? 0)) / 1_000_000;
      readCost = (reads * prefixTokens * readPrice) / 1_000_000;
      storageCost = model.cacheStoragePerMTokHour
        ? (prefixTokens * ASSUMPTIONS.hoursPerMonth * model.cacheStoragePerMTokHour) /
          1_000_000
        : 0;
      inputCost = (requests * freshTokens * model.inputPerMTok) / 1_000_000;
    } else {
      inputCost = (requests * line.avgInputTokens * model.inputPerMTok) / 1_000_000;
    }

    const outputCost = (requests * line.avgOutputTokens * model.outputPerMTok) / 1_000_000;

    parts.input += inputCost * multiplier;
    parts.cacheRead += readCost * multiplier;
    parts.cacheWrite += writeCost * multiplier;
    parts.cacheStorage += storageCost * multiplier;
    parts.output += outputCost * multiplier;
  }

  parts.total =
    parts.input + parts.cacheRead + parts.cacheWrite + parts.cacheStorage + parts.output;
  return parts;
}

function monthlyCost(line: WorkloadLine, model: Model, opts: CostOptions): number {
  return costOfLine(line, model, opts).total;
}

function usd(value: number): string {
  return `$${value.toFixed(value >= 100 ? 0 : 2)}`;
}

/**
 * Cheapest model that clears the line's quality bar for its task type.
 * Falls back to the current model when nothing cheaper clears the bar, so a
 * "must stay frontier" line is never silently downgraded.
 */
export function candidatesFor(line: WorkloadLine): { model: Model; monthlyCost: number }[] {
  const requiredTier = MIN_TIER[line.quality];
  return MODELS.filter((m) => TIER_RANK[tierFor(m, line.taskType)] >= TIER_RANK[requiredTier])
    .map((model) => ({ model, monthlyCost: monthlyCost(line, model, { caching: false, batch: false }) }))
    .sort((a, b) => a.monthlyCost - b.monthlyCost);
}

function tradeoffFor(option: ModelOption, line: WorkloadLine, current: Model): string {
  if (option.model.id === current.id) {
    return "What you run today. Keeping it is the low-risk option: the saving above comes from pricing levers, not from swapping models.";
  }
  const tier = TIER_LABELS[option.tier].toLowerCase();
  const cacheLine = option.model.cacheReadPerMTok === null
    ? "no published prompt cache"
    : `cache reads at ${usd(option.model.cacheReadPerMTok)}/1M`;
  return `${tier} tier for ${TASK_LABELS[line.taskType].toLowerCase()}, ${cacheLine}, ${option.model.batchDiscount > 0 ? `${Math.round(option.model.batchDiscount * 100)}% batch discount` : "no batch discount"}.`;
}

export function optimiseLine(line: WorkloadLine): LineResult {
  const currentModel = getModel(line.modelId);
  const requiredTier = MIN_TIER[line.quality];

  const candidates = candidatesFor(line);
  const currentCost = monthlyCost(line, currentModel, { caching: false, batch: false });
  const cheapest = candidates[0];
  const targetModel =
    cheapest && cheapest.monthlyCost < currentCost ? cheapest.model : currentModel;

  const levers: LeverOutcome[] = [];

  // 1. Downgrade -----------------------------------------------------------
  const afterDowngrade = monthlyCost(line, targetModel, { caching: false, batch: false });
  const downgradeSaving = Math.max(0, currentCost - afterDowngrade);
  levers.push({
    id: "downgrade",
    label: LEVER_LABELS.downgrade,
    monthlySaving: downgradeSaving,
    applied: downgradeSaving > 0.005,
    note:
      targetModel.id === currentModel.id
        ? `${currentModel.name} is already the cheapest model that clears your "${line.quality.replace("_", " ")}" bar for ${TASK_LABELS[line.taskType].toLowerCase()}.`
        : `${currentModel.name} to ${targetModel.name}, which clears the ${TIER_LABELS[requiredTier].toLowerCase()} bar for ${TASK_LABELS[line.taskType].toLowerCase()}.`,
  });

  // 2. Caching -------------------------------------------------------------
  let afterCaching = monthlyCost(line, targetModel, { caching: true, batch: false });
  const cachingApplied = afterCaching < afterDowngrade - 0.005;
  if (!cachingApplied) afterCaching = afterDowngrade;
  levers.push({
    id: "caching",
    label: LEVER_LABELS.caching,
    monthlySaving: Math.max(0, afterDowngrade - afterCaching),
    applied: cachingApplied,
    note: cachingApplied
      ? `${Math.round(line.prefixShare * 100)}% of input is a repeated prefix; it bills at ${usd(targetModel.cacheReadPerMTok ?? 0)}/1M instead of ${usd(targetModel.inputPerMTok)}/1M${targetModel.cacheWritePerMTok ? `, plus a cache write every ${targetModel.cacheTtlMinutes} minutes` : ""}.`
      : targetModel.cacheReadPerMTok === null
        ? `${targetModel.name} publishes no prompt-cache price, so there is nothing to claim here.`
        : line.prefixShare <= 0
          ? "You marked no repeated prefix, so caching has nothing to cache."
          : `Cache writes cost more than the reads save at ${line.requestsPerMonth.toLocaleString("en-US")} requests a month; caching only pays above a higher request volume.`,
  });

  // 3. Batch ---------------------------------------------------------------
  let afterBatch = monthlyCost(line, targetModel, { caching: cachingApplied, batch: true });
  const batchApplied = afterBatch < afterCaching - 0.005;
  if (!batchApplied) afterBatch = afterCaching;
  levers.push({
    id: "batch",
    label: LEVER_LABELS.batch,
    monthlySaving: Math.max(0, afterCaching - afterBatch),
    applied: batchApplied,
    note: batchApplied
      ? `${Math.round(line.batchableShare * 100)}% of requests can wait; they take the provider's ${Math.round(targetModel.batchDiscount * 100)}% batch discount.`
      : targetModel.batchDiscount === 0
        ? `${targetModel.providerLabel} publishes no batch discount for this model, so we assume none.`
        : line.batchableShare <= 0
          ? "You marked no traffic as deferrable, so batch pricing does not apply."
          : "Batch discount is already inside the price used above.",
  });

  // 4. Routing -------------------------------------------------------------
  const easyTier = requiredTier === "frontier" ? "strong" : requiredTier === "strong" ? "mid" : "light";
  const easyModel = MODELS.filter(
    (m) => TIER_RANK[tierFor(m, line.taskType)] >= TIER_RANK[easyTier],
  )
    .map((m) => ({
      model: m,
      cost: monthlyCost(line, m, { caching: cachingApplied, batch: batchApplied }),
    }))
    .sort((a, b) => a.cost - b.cost)[0];

  let afterRouting = afterBatch;
  let routingApplied = false;
  let routingNote: string;
  if (!easyModel || easyModel.model.id === targetModel.id) {
    routingNote =
      "Your quality bar already allows the cheapest models, so splitting traffic would not move the bill.";
  } else {
    const blended =
      (1 - ASSUMPTIONS.routingEasyShare) *
        monthlyCost(line, targetModel, { caching: cachingApplied, batch: batchApplied }) +
      ASSUMPTIONS.routingEasyShare * easyModel.cost;
    if (blended < afterBatch - 0.005) {
      afterRouting = blended;
      routingApplied = true;
      routingNote = `Assumes ${Math.round(ASSUMPTIONS.routingEasyShare * 100)}% of requests are simple enough for ${easyModel.model.name} (${TIER_LABELS[easyTier].toLowerCase()} tier); the other ${100 - Math.round(ASSUMPTIONS.routingEasyShare * 100)}% stay on ${targetModel.name}.`;
    } else {
      routingNote = "Routing to a smaller model does not save money at this workload shape.";
    }
  }
  levers.push({
    id: "routing",
    label: LEVER_LABELS.routing,
    monthlySaving: Math.max(0, afterBatch - afterRouting),
    applied: routingApplied,
    note: routingNote,
  });

  // 5. Committed capacity --------------------------------------------------
  const afterCommitted = afterRouting * (1 - ASSUMPTIONS.committedDiscount);
  levers.push({
    id: "committed",
    label: LEVER_LABELS.committed,
    monthlySaving: afterRouting - afterCommitted,
    applied: true,
    note: "A flat 20% off list price, applied last to whatever the other levers leave. This one needs a Meterline commitment; the rest you can take to your current provider.",
  });

  const optimisedCost = afterCommitted;
  const monthlySaving = Math.max(0, currentCost - optimisedCost);

  const options: ModelOption[] = candidates.slice(0, 3).map(({ model, monthlyCost: cost }) => {
    const option: ModelOption = {
      model,
      tier: tierFor(model, line.taskType),
      monthlyCost: cost,
      tradeoff: "",
    };
    option.tradeoff = tradeoffFor(option, line, currentModel);
    return option;
  });

  const reason =
    targetModel.id === currentModel.id
      ? `${currentModel.name} is already the cheapest model that clears your quality bar for ${TASK_LABELS[line.taskType].toLowerCase()}; the savings come from pricing levers, not a model swap.`
      : `Move ${TASK_LABELS[line.taskType].toLowerCase()} traffic from ${currentModel.name} to ${targetModel.name}: it still clears your "${line.quality.replace("_", " ")}" bar and costs ${usd(targetModel.inputPerMTok)}/${usd(targetModel.outputPerMTok)} per 1M tokens instead of ${usd(currentModel.inputPerMTok)}/${usd(currentModel.outputPerMTok)}.`;

  return {
    line,
    currentModel,
    targetModel,
    requiredTier,
    currentMonthlyCost: currentCost,
    optimisedMonthlyCost: optimisedCost,
    monthlySaving,
    levers,
    options,
    reason,
  };
}

export function optimise(workload: { lines: WorkloadLine[] }): Report {
  const lines = workload.lines.map(optimiseLine);
  const currentMonthlyCost = lines.reduce((sum, l) => sum + l.currentMonthlyCost, 0);
  const optimisedMonthlyCost = lines.reduce((sum, l) => sum + l.optimisedMonthlyCost, 0);
  const monthlySaving = Math.max(0, currentMonthlyCost - optimisedMonthlyCost);

  const leverIds: LeverId[] = ["downgrade", "caching", "batch", "routing", "committed"];
  const leverTotals = leverIds.map((id) => ({
    id,
    label: LEVER_LABELS[id],
    monthlySaving: lines.reduce(
      (sum, l) => sum + (l.levers.find((lever) => lever.id === id)?.monthlySaving ?? 0),
      0,
    ),
  }));

  return {
    lines,
    currentMonthlyCost,
    optimisedMonthlyCost,
    monthlySaving,
    annualSaving: monthlySaving * 12,
    savingsShare: currentMonthlyCost > 0 ? monthlySaving / currentMonthlyCost : 0,
    alreadyEfficient: monthlySaving < ASSUMPTIONS.honestSavingsFloor,
    meterlineWorthy: monthlySaving >= ASSUMPTIONS.meterlineHighlightThreshold,
    leverTotals,
  };
}
