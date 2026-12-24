import { NextResponse } from "next/server";
import {
  DailySpendMeter,
  DEFAULT_DAILY_CAP_USD,
  INTAKE_RATE_LIMIT,
  RateLimiter,
} from "@/lib/intake/limits";
import { providerFromEnv, runIntake } from "@/lib/intake/handler";

/**
 * The only server endpoint that talks to a model. The key never leaves the
 * server, the input is capped, the caller is rate limited per IP, and a daily
 * spend ceiling stops the whole thing before it costs anyone real money.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limiter = new RateLimiter(INTAKE_RATE_LIMIT.requests, INTAKE_RATE_LIMIT.windowMs);
const capUsd = Number(process.env.LLM_DAILY_SPEND_CAP_USD ?? DEFAULT_DAILY_CAP_USD);
const meter = new DailySpendMeter(Number.isFinite(capUsd) && capUsd > 0 ? capUsd : DEFAULT_DAILY_CAP_USD);

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  return request.headers.get("x-real-ip") ?? "local";
}

export async function POST(request: Request) {
  let text = "";
  try {
    const body = (await request.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text : "";
  } catch {
    text = "";
  }

  const { status, body } = await runIntake(
    { text, ip: clientIp(request) },
    { provider: providerFromEnv(), limiter, meter },
  );

  return NextResponse.json(body, { status });
}
