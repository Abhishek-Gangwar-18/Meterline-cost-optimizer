import { describe, expect, it } from "vitest";
import { ASSUMPTIONS, candidatesFor, costOfLine, optimise, optimiseLine } from "../engine";
import { getModel } from "../models";
import { tierFor } from "../tiers";
import type { WorkloadLine } from "../types";

function line(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "line-1",
    label: "Test line",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 1_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    taskType: "chat",
    quality: "good_enough",
    prefixShare: 0,
    batchableShare: 0,
    ...overrides,
  };
}

describe("cost of a line", () => {
  it("prices input and output from the published per-token rates", () => {
    // GPT-6 Luna: $0.10 / 1M input, $0.50 / 1M output.
    // 1,000 requests x (1,000 in + 500 out) = 1M input + 0.5M output tokens.
    const parts = costOfLine(
      line({ modelId: "gpt-6-luna" }),
      getModel("gpt-6-luna"),
      { caching: false, batch: false },
    );
    expect(parts.input).toBeCloseTo(0.1, 10);
    expect(parts.output).toBeCloseTo(0.25, 10);
    expect(parts.total).toBeCloseTo(0.35, 10);
  });

  it("applies the batch discount only to the share of traffic that can wait", () => {
    // Claude Sonnet 5.5: $2 / 1M in, $10 / 1M out. Uncached cost of this line is $7.
    const batchable = line({ modelId: "claude-sonnet-5.5", batchableShare: 1 });
    const partial = line({ modelId: "claude-sonnet-5.5", batchableShare: 0.4 });
    const model = getModel("claude-sonnet-5.5");

    expect(costOfLine(batchable, model, { caching: false, batch: false }).total).toBeCloseTo(7, 6);
    expect(costOfLine(batchable, model, { caching: false, batch: true }).total).toBeCloseTo(3.5, 6);
    // 60% at full price ($4.20) + 40% at half price ($1.40).
    expect(costOfLine(partial, model, { caching: false, batch: true }).total).toBeCloseTo(5.6, 6);
  });

  it("bills the repeated prefix at the cache read rate", () => {
    // Gemini 4 Carbon: $4 in, $0.20 cached in, $20 out, implicit cache (no write fee).
    const cacheable = line({
      modelId: "gemini-4-carbon",
      requestsPerMonth: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 200,
      prefixShare: 0.5,
    });
    const model = getModel("gemini-4-carbon");
    const uncached = costOfLine(cacheable, model, { caching: false, batch: false });
    const cached = costOfLine(cacheable, model, { caching: true, batch: false });

    expect(uncached.total).toBeCloseTo(120, 6); // 10k x 2k x $4/1M + 10k x 200 x $20/1M
    expect(cached.input).toBeCloseTo(40, 6); // half the input is fresh
    expect(cached.cacheRead).toBeCloseTo(2, 6); // half the input is a cached read
    expect(cached.total).toBeCloseTo(82, 6);
  });

  it("charges Anthropic cache writes once per cache window, so caching can lose money", () => {
    // 100 requests a month, 2,000-token prefix, 5-minute cache: every request is a write.
    const small = line({
      modelId: "claude-sonnet-5.5",
      requestsPerMonth: 100,
      avgInputTokens: 2_000,
      avgOutputTokens: 0,
      prefixShare: 1,
    });
    const model = getModel("claude-sonnet-5.5");
    const uncached = costOfLine(small, model, { caching: false, batch: false });
    const cached = costOfLine(small, model, { caching: true, batch: false });

    expect(uncached.total).toBeCloseTo(0.4, 6);
    expect(cached.cacheWrite).toBeCloseTo(0.5, 6); // 100 x 2k x $2.50/1M
    expect(cached.cacheRead).toBeCloseTo(0, 6);
    expect(cached.total).toBeGreaterThan(uncached.total);
  });
});

describe("levers do not double count", () => {
  const workload = {
    lines: [
      line({
        id: "a",
        modelId: "gpt-6.3-astra",
        requestsPerMonth: 120_000,
        avgInputTokens: 1_500,
        avgOutputTokens: 400,
        prefixShare: 0.6,
        batchableShare: 0.5,
      }),
      line({
        id: "b",
        label: "Nightly tagging",
        modelId: "gpt-6.2-sol",
        taskType: "classification",
        quality: "cheapest",
        requestsPerMonth: 200_000,
        avgInputTokens: 800,
        avgOutputTokens: 40,
        prefixShare: 0.3,
        batchableShare: 1,
      }),
    ],
  };

  it("sums the per-lever savings to exactly the total saving", () => {
    for (const result of workload.lines.map(optimiseLine)) {
      const leverSum = result.levers.reduce((sum, lever) => sum + lever.monthlySaving, 0);
      expect(leverSum).toBeCloseTo(result.currentMonthlyCost - result.optimisedMonthlyCost, 8);
    }
  });

  it("reports a total that is smaller than adding each lever up independently", () => {
    const target = workload.lines[0] as WorkloadLine;
    const result = optimiseLine(target);
    const current = getModel(target.modelId);

    const currentCost = costOfLine(target, current, { caching: false, batch: false }).total;
    const targetModel = result.targetModel;

    // The naive way: measure every lever against today's model and add them up.
    const naiveDowngrade =
      currentCost - costOfLine(target, targetModel, { caching: false, batch: false }).total;
    const naiveCaching =
      costOfLine(target, current, { caching: false, batch: false }).total -
      costOfLine(target, current, { caching: true, batch: false }).total;
    const naiveBatch =
      costOfLine(target, current, { caching: true, batch: false }).total -
      costOfLine(target, current, { caching: true, batch: true }).total;

    const engineSaving = result.currentMonthlyCost - result.optimisedMonthlyCost;
    expect(naiveDowngrade + naiveCaching + naiveBatch).toBeGreaterThan(engineSaving);
  });

  it("measures each lever on the previous step's cost, in a fixed order", () => {
    const result = optimiseLine(workload.lines[0] as WorkloadLine);
    expect(result.levers.map((lever) => lever.id)).toEqual([
      "downgrade",
      "caching",
      "batch",
      "routing",
      "committed",
    ]);
    // Committed capacity is 20% of whatever routing left, so it equals a quarter
    // of the optimised spend and never a share of the original bill.
    const committed = result.levers.find((lever) => lever.id === "committed");
    expect(committed?.monthlySaving).toBeCloseTo(
      (result.optimisedMonthlyCost * ASSUMPTIONS.committedDiscount) /
        (1 - ASSUMPTIONS.committedDiscount),
      6,
    );
  });

  it("never reports negative savings or an optimised cost above today's", () => {
    const report = optimise(workload);
    expect(report.monthlySaving).toBeGreaterThanOrEqual(0);
    expect(report.optimisedMonthlyCost).toBeLessThanOrEqual(report.currentMonthlyCost);
    for (const result of report.lines) {
      for (const lever of result.levers) {
        expect(lever.monthlySaving).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("model choice", () => {
  it("keeps a frontier requirement on a frontier model", () => {
    const result = optimiseLine(
      line({ quality: "frontier", taskType: "chat", modelId: "gpt-6.3-astra" }),
    );
    expect(tierFor(result.targetModel, "chat")).toBe("frontier");
    expect(result.targetModel.id).not.toBe("gpt-6-luna");
  });

  it("picks the cheapest model that clears a 'cheapest that works' bar", () => {
    const classification = line({
      taskType: "classification",
      quality: "cheapest",
      avgInputTokens: 2_000,
      avgOutputTokens: 200,
    });
    const cheapest = candidatesFor(classification)[0];
    const result = optimiseLine(classification);
    expect(result.targetModel.id).toBe(cheapest?.model.id);
    expect(result.targetModel.id).toBe("mistral-5-nano");
  });

  it("skips routing when the quality bar already allows the cheapest models", () => {
    const result = optimiseLine(line({ quality: "cheapest", taskType: "classification" }));
    const routing = result.levers.find((lever) => lever.id === "routing");
    expect(routing?.applied).toBe(false);
    expect(routing?.monthlySaving).toBe(0);
  });
});

describe("honesty", () => {
  it("says an efficient workload is efficient instead of inventing savings", () => {
    const report = optimise({
      lines: [
        line({
          modelId: "gpt-6-luna",
          quality: "cheapest",
          taskType: "classification",
          requestsPerMonth: 500,
          avgInputTokens: 300,
          avgOutputTokens: 100,
        }),
      ],
    });
    expect(report.monthlySaving).toBeLessThan(ASSUMPTIONS.honestSavingsFloor);
    expect(report.alreadyEfficient).toBe(true);
  });

  it("aggregates lines and annualises the monthly saving", () => {
    const report = optimise({
      lines: [
        line({ id: "a", requestsPerMonth: 100_000 }),
        line({ id: "b", requestsPerMonth: 50_000, modelId: "claude-sonnet-5.5" }),
      ],
    });
    const lineSum = report.lines.reduce((sum, l) => sum + l.currentMonthlyCost, 0);
    expect(report.currentMonthlyCost).toBeCloseTo(lineSum, 8);
    expect(report.annualSaving).toBeCloseTo(report.monthlySaving * 12, 8);
    const leverSum = report.leverTotals.reduce((sum, lever) => sum + lever.monthlySaving, 0);
    expect(leverSum).toBeCloseTo(report.monthlySaving, 6);
  });
});
