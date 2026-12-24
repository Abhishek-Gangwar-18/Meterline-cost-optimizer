import { z } from "zod";
import { MODELS } from "../models";
import { QUALITY_LEVELS, TASK_TYPES, newLineId } from "../workload";
import type { WorkloadLine } from "../types";

/**
 * The contract for the plain-English intake.
 *
 * The LLM is asked to return exactly this shape. It is validated here before
 * any cost is calculated, and a payload that fails validation never reaches the
 * engine. `inferred` is the list of fields the model had to guess, so the review
 * step can mark them instead of presenting a guess as a fact.
 */

export const INFERRABLE_FIELDS = [
  "label",
  "modelId",
  "requestsPerMonth",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "quality",
  "prefixShare",
  "batchableShare",
] as const;

export type InferredField = (typeof INFERRABLE_FIELDS)[number];

const modelIds = MODELS.map((m) => m.id) as [string, ...string[]];

export const intakeLineSchema = z.object({
  label: z.string().min(1).max(60),
  modelId: z.enum(modelIds),
  requestsPerMonth: z.number().int().min(1).max(1_000_000_000),
  avgInputTokens: z.number().int().min(1).max(1_000_000),
  avgOutputTokens: z.number().int().min(0).max(1_000_000),
  taskType: z.enum(TASK_TYPES),
  quality: z.enum(QUALITY_LEVELS),
  prefixShare: z.number().min(0).max(1),
  batchableShare: z.number().min(0).max(1),
  inferred: z.array(z.enum(INFERRABLE_FIELDS)).max(INFERRABLE_FIELDS.length).default([]),
});

export const intakeResponseSchema = z.object({
  lines: z.array(intakeLineSchema).min(1).max(6),
  notes: z.array(z.string().max(200)).max(5).default([]),
});

export type IntakeLine = z.infer<typeof intakeLineSchema>;
export type IntakeResponse = z.infer<typeof intakeResponseSchema>;

export interface ParsedIntake {
  lines: WorkloadLine[];
  inferred: Record<string, InferredField[]>;
  notes: string[];
}

export function parseIntake(raw: unknown): ParsedIntake {
  const parsed = intakeResponseSchema.parse(raw);
  const inferred: Record<string, InferredField[]> = {};
  const lines = parsed.lines.map((line) => {
    const id = newLineId();
    inferred[id] = line.inferred;
    return {
      id,
      label: line.label,
      modelId: line.modelId,
      requestsPerMonth: line.requestsPerMonth,
      avgInputTokens: line.avgInputTokens,
      avgOutputTokens: line.avgOutputTokens,
      taskType: line.taskType,
      quality: line.quality,
      prefixShare: line.prefixShare,
      batchableShare: line.batchableShare,
    } satisfies WorkloadLine;
  });
  return { lines, inferred, notes: parsed.notes };
}

/** Human-readable validation errors, used in the repair retry and in tests. */
export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}
