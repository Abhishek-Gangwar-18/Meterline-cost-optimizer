import { MODELS } from "../models";
import type { WorkloadLine } from "../types";
import {
  DailySpendMeter,
  INTAKE_MAX_INPUT_CHARS,
  INTAKE_TIMEOUT_MS,
  RateLimiter,
} from "./limits";
import {
  anthropicProvider,
  openAICompatibleProvider,
  stubProvider,
  type IntakeProvider,
} from "./providers";
import { describeIssues, parseIntake, type InferredField } from "./schema";

/**
 * The intake handler, separated from the Next route so it can be tested without
 * a server or a network. Every dependency (provider, limiter, spend meter,
 * timeout) is injected.
 *
 * The order of checks is deliberate: cheap rejections first (empty, too long,
 * rate limit), then budget, then the provider. Nothing reaches a paid call
 * before the free checks have passed.
 */

export type IntakeFailureReason =
  | "empty"
  | "too_long"
  | "rate_limited"
  | "no_provider"
  | "capped"
  | "timeout"
  | "invalid"
  | "provider_error";

export interface IntakeSuccess {
  ok: true;
  provider: string;
  model: string;
  retried: boolean;
  lines: WorkloadLine[];
  inferred: Record<string, InferredField[]>;
  notes: string[];
  spend: { spentUsd: number; capUsd: number };
}

export interface IntakeFailure {
  ok: false;
  reason: IntakeFailureReason;
  message: string;
  retryAfterSeconds?: number;
}

export type IntakeBody = IntakeSuccess | IntakeFailure;

export interface IntakeDeps {
  provider: IntakeProvider | null;
  limiter: RateLimiter;
  meter: DailySpendMeter;
  timeoutMs?: number;
}

export const MODEL_IDS = MODELS.map((m) => m.id);

/** Rough cost of one call, using the same price table the report uses. */
export function estimateCallCostUsd(
  modelId: string,
  usage: { inputTokens: number; outputTokens: number },
): number {
  const known = MODELS.find((m) => m.id === modelId);
  const input = known?.inputPerMTok ?? 1;
  const output = known?.outputPerMTok ?? 5;
  return (usage.inputTokens * input + usage.outputTokens * output) / 1_000_000;
}

class TimeoutError extends Error {}

/**
 * Races the provider against a timer, so a provider that ignores the abort
 * signal still cannot hold the request open.
 */
async function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError("intake timed out"));
    }, ms);
  });
  try {
    return await Promise.race([work(controller.signal), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function failure(
  reason: IntakeFailureReason,
  message: string,
  retryAfterSeconds?: number,
): IntakeFailure {
  return retryAfterSeconds === undefined
    ? { ok: false, reason, message }
    : { ok: false, reason, message, retryAfterSeconds };
}

function tryParse(
  raw: string,
): { ok: true; value: ReturnType<typeof parseIntake> } | { ok: false; errors: string } {
  let json: unknown;
  try {
    json = JSON.parse(stripFences(raw));
  } catch {
    return { ok: false, errors: "reply was not valid JSON" };
  }
  try {
    return { ok: true, value: parseIntake(json) };
  } catch (error) {
    const issues =
      error && typeof error === "object" && "issues" in error
        ? describeIssues(error as Parameters<typeof describeIssues>[0])
        : "payload did not match the schema";
    return { ok: false, errors: issues };
  }
}

/** Models sometimes wrap JSON in fences even when told not to. */
function stripFences(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
}

export async function runIntake(
  input: { text: string; ip: string },
  deps: IntakeDeps,
): Promise<{ status: number; body: IntakeBody }> {
  const text = input.text.trim();

  if (text.length === 0) {
    return { status: 400, body: failure("empty", "Describe your workload in a sentence first.") };
  }
  if (text.length > INTAKE_MAX_INPUT_CHARS) {
    return {
      status: 400,
      body: failure(
        "too_long",
        `Keep the description under ${INTAKE_MAX_INPUT_CHARS} characters. The manual form below has no limit.`,
      ),
    };
  }

  const limit = deps.limiter.check(input.ip);
  if (!limit.allowed) {
    return {
      status: 429,
      body: failure(
        "rate_limited",
        "That is a lot of attempts from one connection. Try again in a few minutes, or use the manual form.",
        limit.retryAfterSeconds,
      ),
    };
  }

  if (!deps.provider) {
    return {
      status: 503,
      body: failure(
        "no_provider",
        "Plain-English intake is not configured on this deployment. The manual form below does the same job.",
      ),
    };
  }

  if (!deps.meter.canSpend()) {
    return {
      status: 429,
      body: failure(
        "capped",
        "The daily budget for the AI intake is used up. It resets at midnight UTC; the manual form works now.",
      ),
    };
  }

  const provider = deps.provider;
  const timeoutMs = deps.timeoutMs ?? INTAKE_TIMEOUT_MS;

  
  async function call(repair?: { previous: string; errors: string }) {
    try {
      const result = await withTimeout(
        (signal) => provider.extract({ text, repair, signal }),
        timeoutMs,
      );

      deps.meter.record(
        estimateCallCostUsd(provider.model, result.usage),
      );

      return { ok: true as const, result };
    } catch (error) {
      console.error(
        "[INTAKE PROVIDER ERROR]",
        error instanceof Error ? error.message : String(error),
      );

      if (error instanceof TimeoutError) {
        return { ok: false as const, kind: "timeout" as const };
      }

      return { ok: false as const, kind: "error" as const };
    }
  }

    try {
      const result = await withTimeout(
        (signal) => provider.extract({ text, repair, signal }),
        timeoutMs,
      );
      deps.meter.record(estimateCallCostUsd(provider.model, result.usage));
      return { ok: true as const, result };
    } } catch (error) {
  console.error(
    "[INTAKE PROVIDER ERROR]",
    error instanceof Error ? error.message : String(error)
  );

  if (error instanceof TimeoutError)
    return { ok: false as const, kind: "timeout" as const };

  return { ok: false as const, kind: "error" as const };
}
  }

  const first = await call();
  if (!first.ok) {
    return first.kind === "timeout"
      ? {
          status: 504,
          body: failure(
            "timeout",
            "The model took too long to answer. Use the manual form below, or try again.",
          ),
        }
      : {
          status: 502,
          body: failure(
            "provider_error",
            "The model could not be reached. The manual form below still works.",
          ),
        };
  }

  let retried = false;
  let parsed = tryParse(first.result.raw);

  if (!parsed.ok) {
    // One repair attempt, with the validation errors fed back. Then we stop.
    retried = true;
    const repair = await call({ previous: first.result.raw, errors: parsed.errors });
    if (!repair.ok) {
      return repair.kind === "timeout"
        ? {
            status: 504,
            body: failure(
              "timeout",
              "The model took too long to answer. Use the manual form below.",
            ),
          }
        : {
            status: 502,
            body: failure(
              "provider_error",
              "The model could not be reached. The manual form below still works.",
            ),
          };
    }
    parsed = tryParse(repair.result.raw);
  }

  if (!parsed.ok) {
    return {
      status: 422,
      body: failure(
        "invalid",
        "The model's answer did not match the workload schema, so we did not use it. Fill in the manual form below.",
      ),
    };
  }

  const spend = deps.meter.snapshot();
  return {
    status: 200,
    body: {
      ok: true,
      provider: provider.name,
      model: provider.model,
      retried,
      lines: parsed.value.lines,
      inferred: parsed.value.inferred,
      notes: parsed.value.notes,
      spend: { spentUsd: Number(spend.spentUsd.toFixed(4)), capUsd: spend.capUsd },
    },
  };
}

export function providerFromEnv(env: Record<string, string | undefined> = process.env): IntakeProvider | null {
  const modelIds = MODEL_IDS;
  const explicit = env.INTAKE_PROVIDER;

  if (explicit === "stub") return stubProvider(modelIds);

  if (explicit === "openai" || (!explicit && env.OPENAI_API_KEY)) {
    if (!env.OPENAI_API_KEY) return null;
    return openAICompatibleProvider({
      name: "openai",
      baseUrl: env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
      apiKey: env.OPENAI_API_KEY,
      model: env.INTAKE_MODEL ?? "gpt-6-luna",
      modelIds,
    });
  }

  if (explicit === "anthropic" || (!explicit && env.ANTHROPIC_API_KEY)) {
    if (!env.ANTHROPIC_API_KEY) return null;
    return anthropicProvider({
      apiKey: env.ANTHROPIC_API_KEY,
      model: env.INTAKE_MODEL ?? "claude-haiku-5.5",
      modelIds,
    });
  }

  return null;
}
