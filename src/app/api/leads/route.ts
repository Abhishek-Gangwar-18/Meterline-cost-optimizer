import { NextResponse } from "next/server";
import { RateLimiter } from "@/lib/intake/limits";
import { LEAD_RATE_LIMIT, runLeadCapture } from "@/lib/leads/handler";
import { emailSenderFromEnv } from "@/lib/leads/email";
import { leadStoreFromEnv } from "@/lib/leads/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lead capture endpoint. Public and unauthenticated by design, so every input is
 * bounded, the caller is rate limited per IP, and the response says whether the
 * email was actually sent or only logged by this deployment.
 */

const limiter = new RateLimiter(LEAD_RATE_LIMIT.requests, LEAD_RATE_LIMIT.windowMs);
const store = leadStoreFromEnv();
const email = emailSenderFromEnv();

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  return request.headers.get("x-real-ip") ?? "local";
}

export async function POST(request: Request) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;
  const { status, body: result } = await runLeadCapture(
    body,
    { ip: clientIp(request) },
    { store, email, limiter, siteUrl },
  );

  return NextResponse.json(result, { status });
}
