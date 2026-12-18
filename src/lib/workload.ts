import { z } from "zod";
import { MODELS } from "./models";
import type { Workload, WorkloadLine } from "./types";

/**
 * The workload schema is the contract between the form, the shareable URL and
 * (later) the plain-English intake. The LLM will be asked to produce exactly
 * this shape, and it will be validated here before any cost is calculated.
 */

export const TASK_TYPES = [
  "chat",
  "classification",
  "summarization",
  "code",
  "rag",
  "agentic",
] as const;

export const QUALITY_LEVELS = ["frontier", "good_enough", "cheapest"] as const;

const modelIds = MODELS.map((m) => m.id) as [string, ...string[]];

export const workloadLineSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(80),
  modelId: z.enum(modelIds),
  requestsPerMonth: z.number().int().min(0).max(1_000_000_000),
  avgInputTokens: z.number().int().min(0).max(2_000_000),
  avgOutputTokens: z.number().int().min(0).max(2_000_000),
  taskType: z.enum(TASK_TYPES),
  quality: z.enum(QUALITY_LEVELS),
  prefixShare: z.number().min(0).max(1),
  batchableShare: z.number().min(0).max(1),
});

export const workloadSchema = z.object({
  lines: z.array(workloadLineSchema).min(1).max(12),
});

export function newLineId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `line-${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyLine(): WorkloadLine {
  return {
    id: newLineId(),
    label: "Chat assistant",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 40_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 350,
    taskType: "chat",
    quality: "good_enough",
    prefixShare: 0.5,
    batchableShare: 0,
  };
}

export const DEFAULT_WORKLOAD: Workload = { lines: [emptyLine()] };

/** URL-safe base64 of the JSON payload, so a report can be shared as a link. */
export function encodeWorkload(workload: Workload): string {
  const json = JSON.stringify(workloadSchema.parse(workload));
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeWorkload(encoded: string): Workload | null {
  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const parsed = workloadSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
