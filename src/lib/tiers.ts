import type { Model, QualityRequirement, TaskType, Tier } from "./types";

/**
 * Quality tiers, per task type.
 *
 * A model's tier comes from one public number: its Artificial Analysis
 * Intelligence Index (https://artificialanalysis.ai/leaderboards/models,
 * read 2026-12-21, with the thresholds shifted on that date as explained below).
 * task type. Reasoning for each threshold, and every model's index, lives in
 * MODEL_TIERS.md.
 *
 * The point of the thresholds is that "good enough" is a different bar for
 * classifying support tickets than for an agent that edits a codebase.
 */

export const TIER_RANK: Record<Tier, number> = {
  light: 1,
  mid: 2,
  strong: 3,
  frontier: 4,
};

export const TIER_LABELS: Record<Tier, string> = {
  frontier: "Frontier",
  strong: "Strong",
  mid: "Mid",
  light: "Light",
};

export interface TierThresholds {
  /** Minimum index to count as frontier for this task. */
  frontier: number;
  /** Minimum index to count as strong. */
  strong: number;
  /** Minimum index to count as mid. Anything below is light. */
  mid: number;
}

/**
 * Thresholds were set on 20 December against that day's index and moved down by
 * three points on 21 December, when every model in the same reading dropped by
 * roughly three (65 to 62, 64 to 61, 60 to 55, and so on). That looks like the
 * leaderboard renormalised its scale rather than every model getting worse, so
 * the thresholds moved with it to keep the same meaning. The alternative,
 * leaving them fixed, would have quietly demoted half the catalogue on a
 * measurement change.
 */
export const TIER_THRESHOLDS: Record<TaskType, TierThresholds> = {
  // Open-ended conversation: users notice a weak chat model immediately.
  chat: { frontier: 57, strong: 42, mid: 25 },
  // Labels and extracted fields are checked by code or spot review, so a
  // smaller model is often enough.
  classification: { frontier: 47, strong: 32, mid: 17 },
  // Summaries are read by humans but mistakes are cheap to fix.
  summarization: { frontier: 52, strong: 37, mid: 22 },
  // Code has to compile and pass tests; weaker models burn review time.
  code: { frontier: 57, strong: 42, mid: 27 },
  // Retrieval answers are grounded in supplied context, which lowers the bar a
  // little, but wrong answers are visible to end users.
  rag: { frontier: 52, strong: 37, mid: 22 },
  // Multi-step tool use compounds small errors.
  agentic: { frontier: 57, strong: 45, mid: 29 },
};

export const TASK_LABELS: Record<TaskType, string> = {
  chat: "Chat",
  classification: "Classification / extraction",
  summarization: "Summarisation",
  code: "Code generation",
  rag: "RAG / Q&A",
  agentic: "Agentic / multi-step",
};

export const QUALITY_LABELS: Record<QualityRequirement, string> = {
  frontier: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest: "Cheapest that works",
};

/** The lowest tier each quality requirement accepts. */
export const MIN_TIER: Record<QualityRequirement, Tier> = {
  frontier: "frontier",
  good_enough: "strong",
  cheapest: "light",
};

export function tierFor(model: Model, taskType: TaskType): Tier {
  if (model.intelligenceIndex === null) {
    return model.manualTier ?? "light";
  }
  const thresholds = TIER_THRESHOLDS[taskType];
  const index = model.intelligenceIndex;
  if (index >= thresholds.frontier) return "frontier";
  if (index >= thresholds.strong) return "strong";
  if (index >= thresholds.mid) return "mid";
  return "light";
}

export function meetsRequirement(
  model: Model,
  taskType: TaskType,
  requirement: QualityRequirement,
): boolean {
  return TIER_RANK[tierFor(model, taskType)] >= TIER_RANK[MIN_TIER[requirement]];
}

/** One tier below `tier`, floored at light. Used for the routing split. */
export function tierBelow(tier: Tier): Tier {
  const rank = TIER_RANK[tier];
  if (rank <= 1) return "light";
  if (rank === 2) return "light";
  if (rank === 3) return "mid";
  return "strong";
}
