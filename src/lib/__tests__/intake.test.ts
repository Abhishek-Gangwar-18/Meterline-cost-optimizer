import { describe, expect, it } from "vitest";
import { DailySpendMeter, RateLimiter } from "../intake/limits";
import { runIntake, type IntakeDeps } from "../intake/handler";
import type { IntakeProvider } from "../intake/providers";

const VALID = JSON.stringify({
  lines: [
    {
      label: "Support bot",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 40000,
      avgInputTokens: 1200,
      avgOutputTokens: 350,
      taskType: "chat",
      quality: "good_enough",
      prefixShare: 0.5,
      batchableShare: 0,
      inferred: ["avgInputTokens", "avgOutputTokens"],
    },
  ],
  notes: ["Guessed token counts from a long system prompt."],
});

function fakeProvider(replies: (string | Error | "hang")[]): IntakeProvider & { calls: number } {
  const state = { calls: 0 };
  return {
    name: "fake",
    model: "gpt-6-luna",
    get calls() {
      return state.calls;
    },
    async extract() {
      const reply = replies[Math.min(state.calls, replies.length - 1)] ?? "";
      state.calls += 1;
      if (reply === "hang") return new Promise(() => {});
      if (reply instanceof Error) throw reply;
      return { raw: reply, usage: { inputTokens: 1200, outputTokens: 200 } };
    },
  };
}

function deps(overrides: Partial<IntakeDeps> = {}): IntakeDeps {
  return {
    provider: fakeProvider([VALID]),
    limiter: new RateLimiter(8, 60_000),
    meter: new DailySpendMeter(5),
    timeoutMs: 60,
    ...overrides,
  };
}

describe("plain-English intake", () => {
  it("returns validated workload lines and marks the fields the model guessed", async () => {
    const { status, body } = await runIntake({ text: "support bot, 40k chats a month", ip: "1.1.1.1" }, deps());
    expect(status).toBe(200);
    if (!body.ok) throw new Error("expected success");
    expect(body.lines).toHaveLength(1);
    expect(body.lines[0]?.modelId).toBe("gpt-6.3-astra");
    expect(body.lines[0]?.requestsPerMonth).toBe(40000);
    const inferred = body.inferred[body.lines[0]!.id];
    expect(inferred).toContain("avgInputTokens");
    expect(body.retried).toBe(false);
  });

  it("accepts JSON wrapped in markdown fences", async () => {
    const fenced = "```json\n" + VALID + "\n```";
    const { status } = await runIntake({ text: "support bot", ip: "1.1.1.1" }, deps({ provider: fakeProvider([fenced]) }));
    expect(status).toBe(200);
  });

  it("retries once with the validation errors, then succeeds", async () => {
    const provider = fakeProvider(["{ not json", VALID]);
    const { status, body } = await runIntake({ text: "support bot", ip: "1.1.1.1" }, deps({ provider }));
    expect(status).toBe(200);
    if (!body.ok) throw new Error("expected success");
    expect(body.retried).toBe(true);
    expect(provider.calls).toBe(2);
  });

  it("falls back when the reply is still invalid after the repair attempt", async () => {
    const provider = fakeProvider(["{ not json", "{ still not json"]);
    const { status, body } = await runIntake({ text: "support bot", ip: "1.1.1.1" }, deps({ provider }));
    expect(status).toBe(422);
    expect(body.ok).toBe(false);
    if (body.ok) return;
    expect(body.reason).toBe("invalid");
    expect(provider.calls).toBe(2);
  });

  it("rejects a schema-valid JSON object that breaks the rules, e.g. shares as percentages", async () => {
    const wrong = JSON.parse(VALID);
    wrong.lines[0].prefixShare = 50;
    const provider = fakeProvider([JSON.stringify(wrong), JSON.stringify(wrong)]);
    const { status, body } = await runIntake({ text: "support bot", ip: "1.1.1.1" }, deps({ provider }));
    expect(status).toBe(422);
    expect(body.ok).toBe(false);
  });

  it("rejects a model id that is not in the price table", async () => {
    const wrong = JSON.parse(VALID);
    wrong.lines[0].modelId = "gpt-9-imaginary";
    const { status } = await runIntake(
      { text: "support bot", ip: "1.1.1.1" },
      deps({ provider: fakeProvider([JSON.stringify(wrong), JSON.stringify(wrong)]) }),
    );
    expect(status).toBe(422);
  });

  it("times out instead of hanging when the provider never answers", async () => {
    const started = Date.now();
    const { status, body } = await runIntake(
      { text: "support bot", ip: "1.1.1.1" },
      deps({ provider: fakeProvider(["hang"]), timeoutMs: 30 }),
    );
    expect(status).toBe(504);
    if (body.ok) throw new Error("expected failure");
    expect(body.reason).toBe("timeout");
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("reports a provider error without pretending to have a result", async () => {
    const { status, body } = await runIntake(
      { text: "support bot", ip: "1.1.1.1" },
      deps({ provider: fakeProvider([new Error("500")]) }),
    );
    expect(status).toBe(502);
    if (body.ok) throw new Error("expected failure");
    expect(body.reason).toBe("provider_error");
  });

  it("refuses to call the provider once the daily cap is spent", async () => {
    const provider = fakeProvider([VALID]);
    const meter = new DailySpendMeter(0);
    const { status, body } = await runIntake({ text: "support bot", ip: "1.1.1.1" }, deps({ provider, meter }));
    expect(status).toBe(429);
    if (body.ok) throw new Error("expected failure");
    expect(body.reason).toBe("capped");
    expect(provider.calls).toBe(0);
  });

  it("records spend after a call and stops at the cap on a later request", async () => {
    const meter = new DailySpendMeter(0.000001);
    const first = await runIntake({ text: "support bot", ip: "1.1.1.1" }, deps({ meter }));
    expect(first.status).toBe(200);
    expect(meter.snapshot().spentUsd).toBeGreaterThan(0);
    const second = await runIntake({ text: "support bot", ip: "1.1.1.2" }, deps({ meter }));
    expect(second.status).toBe(429);
  });

  it("rate limits one connection without affecting another", async () => {
    const shared = deps({ limiter: new RateLimiter(1, 60_000) });
    const first = await runIntake({ text: "support bot", ip: "9.9.9.9" }, shared);
    const second = await runIntake({ text: "support bot", ip: "9.9.9.9" }, shared);
    const other = await runIntake({ text: "support bot", ip: "8.8.8.8" }, shared);
    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
    expect(other.status).toBe(200);
  });

  it("says the feature is unavailable when no provider is configured", async () => {
    const { status, body } = await runIntake({ text: "support bot", ip: "1.1.1.1" }, deps({ provider: null }));
    expect(status).toBe(503);
    if (body.ok) throw new Error("expected failure");
    expect(body.reason).toBe("no_provider");
  });

  it("rejects an empty description and an over-long one before any provider call", async () => {
    const provider = fakeProvider([VALID]);
    const empty = await runIntake({ text: "   ", ip: "1.1.1.1" }, deps({ provider }));
    const long = await runIntake({ text: "x".repeat(2000), ip: "1.1.1.1" }, deps({ provider }));
    expect(empty.status).toBe(400);
    expect(long.status).toBe(400);
    expect(provider.calls).toBe(0);
  });
});
