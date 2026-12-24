/** Shared domain types for the Meterline cost optimizer. */

export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "together";

export type TaskType =
  | "chat"
  | "classification"
  | "summarization"
  | "code"
  | "rag"
  | "agentic";

export type QualityRequirement = "frontier" | "good_enough" | "cheapest";

export type Tier = "frontier" | "strong" | "mid" | "light";

/** Where a model sits in its provider's line-up, by price and positioning. */
export type ModelClass = "flagship" | "mid" | "small";

export interface Model {
  id: string;
  provider: ProviderId;
  providerLabel: string;
  name: string;
  modelClass: ModelClass;
  /** USD per 1M input tokens, standard (non-batch) tier. */
  inputPerMTok: number;
  /** USD per 1M output tokens, standard tier. */
  outputPerMTok: number;
  /** USD per 1M cached input tokens read. null = provider offers no prompt cache. */
  cacheReadPerMTok: number | null;
  /**
   * USD per 1M tokens written into the cache. null = no write premium charged
   * (implicit caching, or the provider bills writes at the normal input rate).
   */
  cacheWritePerMTok: number | null;
  /**
   * Cache lifetime in minutes. Drives how often a prefix must be rewritten per
   * month. null = provider-managed cache with no write premium, so every
   * request is priced as a read.
   */
  cacheTtlMinutes: number | null;
  /** USD per 1M tokens per hour of cache storage, where the provider charges it. */
  cacheStoragePerMTokHour?: number | null;
  /** Fraction taken off standard prices by the provider's batch / off-peak tier. */
  batchDiscount: number;
  /** Human note about the batch or cache caveat, shown in the assumptions panel. */
  batchNote?: string;
  contextWindow: number;
  /**
   * Artificial Analysis Intelligence Index at the check date. null when the
   * model is not yet covered; tiers then fall back to `manualTier`.
   */
  intelligenceIndex: number | null;
  manualTier?: Tier;
  /** Official pricing page this row was read from. */
  sourceUrl: string;
  /** ISO date the price was last verified. */
  checkedAt: string;
  note?: string;
}

export interface WorkloadLine {
  id: string;
  label: string;
  modelId: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  quality: QualityRequirement;
  /** Share of input tokens that is a repeated prefix (0-1). */
  prefixShare: number;
  /** Share of requests that can wait up to 24h for a batch result (0-1). */
  batchableShare: number;
}

export interface Workload {
  lines: WorkloadLine[];
}

export interface CostParts {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  cacheStorage: number;
  output: number;
  total: number;
}

export type LeverId =
  | "downgrade"
  | "caching"
  | "batch"
  | "routing"
  | "committed";

export interface LeverOutcome {
  id: LeverId;
  label: string;
  /** Monthly USD saved by this lever, measured on the previous step's cost. */
  monthlySaving: number;
  applied: boolean;
  /** Why the lever was skipped, or the assumption behind it. */
  note: string;
}

export interface ModelOption {
  model: Model;
  tier: Tier;
  monthlyCost: number;
  tradeoff: string;
}

export interface LineResult {
  line: WorkloadLine;
  currentModel: Model;
  targetModel: Model;
  requiredTier: Tier;
  currentMonthlyCost: number;
  optimisedMonthlyCost: number;
  monthlySaving: number;
  levers: LeverOutcome[];
  options: ModelOption[];
  reason: string;
}

export interface Report {
  lines: LineResult[];
  currentMonthlyCost: number;
  optimisedMonthlyCost: number;
  monthlySaving: number;
  annualSaving: number;
  savingsShare: number;
  /** True when the setup is already efficient and we say so instead of inventing savings. */
  alreadyEfficient: boolean;
  meterlineWorthy: boolean;
  leverTotals: { id: LeverId; label: string; monthlySaving: number }[];
}
