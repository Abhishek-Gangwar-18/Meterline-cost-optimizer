import { describe, expect, it } from "vitest";
import { decodeWorkload, encodeWorkload, workloadSchema } from "../workload";
import type { Workload } from "../types";

/** A payload shaped exactly like the one the plain-English intake will produce. */
const llmShaped = {
  lines: [
    {
      id: "llm-1",
      label: "Support bot",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 40_000,
      avgInputTokens: 1_200,
      avgOutputTokens: 350,
      taskType: "chat",
      quality: "good_enough",
      prefixShare: 0.5,
      batchableShare: 0,
    },
    {
      id: "llm-2",
      label: "Nightly ticket tagging",
      modelId: "gpt-6.2-sol",
      requestsPerMonth: 200_000,
      avgInputTokens: 800,
      avgOutputTokens: 40,
      taskType: "classification",
      quality: "cheapest",
      prefixShare: 0.2,
      batchableShare: 1,
    },
  ],
};

describe("workload validation", () => {
  it("accepts a well-formed intake payload", () => {
    const parsed = workloadSchema.safeParse(llmShaped);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.lines).toHaveLength(2);
  });

  it("rejects a share outside 0-1 and a negative token count", () => {
    const badShare = structuredClone(llmShaped);
    badShare.lines[0]!.prefixShare = 1.4;
    expect(workloadSchema.safeParse(badShare).success).toBe(false);

    const badTokens = structuredClone(llmShaped);
    badTokens.lines[1]!.avgInputTokens = -5;
    expect(workloadSchema.safeParse(badTokens).success).toBe(false);
  });

  it("rejects a model id that is not in the price table", () => {
    const unknownModel = structuredClone(llmShaped);
    unknownModel.lines[0]!.modelId = "gpt-9-imaginary";
    const parsed = workloadSchema.safeParse(unknownModel);
    expect(parsed.success).toBe(false);
  });

  it("rejects an empty workload", () => {
    expect(workloadSchema.safeParse({ lines: [] }).success).toBe(false);
  });
});

describe("share link encoding", () => {
  it("round-trips a workload through the URL-safe payload", () => {
    const workload = llmShaped as Workload;
    const encoded = encodeWorkload(workload);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    const decoded = decodeWorkload(encoded);
    expect(decoded).toEqual(workload);
  });

  it("returns null for a corrupted link instead of throwing", () => {
    expect(decodeWorkload("not-a-real-payload")).toBeNull();
  });
});
