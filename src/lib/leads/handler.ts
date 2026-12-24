import { createHash, randomUUID } from "node:crypto";
import { optimise } from "../engine";
import { decodeWorkload } from "../workload";
import { RateLimiter } from "../intake/limits";
import { buildPriceAlertEmail, buildReportEmail, type EmailSender } from "./email";
import { leadInputSchema, type Lead } from "./schema";
import type { LeadStore } from "./store";

/**
 * Lead capture: validate, protect, store, email, and say exactly what happened.
 *
 * It is deliberately boring and synchronous from the caller's point of view: one
 * POST, one row, one email. The abuse protection is the same shape as the intake
 * endpoint (input caps, per-IP rate limit, honeypot) plus a dedupe so a visitor
 * refreshing the page cannot create ten rows.
 */

export type LeadFailureReason =
  | "invalid"
  | "rate_limited"
  | "bad_report"
  | "store_error"
  | "email_error";

export interface LeadSuccess {
  ok: true;
  duplicate: boolean;
  email: "sent" | "logged" | "skipped";
  message: string;
}

export interface LeadFailure {
  ok: false;
  reason: LeadFailureReason;
  message: string;
  retryAfterSeconds?: number;
}

export type LeadResult = LeadSuccess | LeadFailure;

export interface LeadDeps {
  store: LeadStore;
  email: EmailSender;
  limiter: RateLimiter;
  siteUrl: string;
  now?: () => number;
}

export const LEAD_RATE_LIMIT = { requests: 5, windowMs: 60 * 60 * 1000 };

export function payloadHash(payload: string): string {
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

export async function runLeadCapture(
  raw: unknown,
  meta: { ip: string },
  deps: LeadDeps,
): Promise<{ status: number; body: LeadResult }> {
  const parsed = leadInputSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      status: 400,
      body: {
        ok: false,
        reason: "invalid",
        message:
          first?.path[0] === "email"
            ? "That email address does not look right."
            : "Some fields are too long or missing. Shorten them and try again.",
      },
    };
  }

  const input = parsed.data;

  // Honeypot: a real browser leaves this empty. Pretend it worked so a bot
  // learns nothing, and store nothing.
  if (input.website.trim().length > 0) {
    return {
      status: 200,
      body: { ok: true, duplicate: false, email: "skipped", message: "Report saved." },
    };
  }

  const limit = deps.limiter.check(meta.ip);
  if (!limit.allowed) {
    return {
      status: 429,
      body: {
        ok: false,
        reason: "rate_limited",
        message: "That is a lot of requests from one connection. Try again in an hour.",
        retryAfterSeconds: limit.retryAfterSeconds,
      },
    };
  }

  const workload = decodeWorkload(input.payload);
  if (!workload) {
    return {
      status: 400,
      body: {
        ok: false,
        reason: "bad_report",
        message: "That report link could not be read, so there is nothing to email.",
      },
    };
  }

  const report = optimise(workload);
  const hash = payloadHash(input.payload);
  const duplicate = await deps.store.has(input.email, hash, input.source);
  const now = deps.now ? deps.now() : Date.now();

  const lead: Lead = {
    id: randomUUID(),
    email: input.email,
    company: input.company,
    role: input.role,
    spendBand: input.spendBand,
    wantsCall: input.wantsCall,
    source: input.source,
    createdAt: new Date(now).toISOString(),
    payloadHash: hash,
    monthlySaving: Number(report.monthlySaving.toFixed(2)),
    annualSaving: Number(report.annualSaving.toFixed(2)),
  };

  if (!duplicate) {
    try {
      await deps.store.save(lead);
    } catch {
      return {
        status: 503,
        body: {
          ok: false,
          reason: "store_error",
          message: "We could not save that just now. Your report link still works without an email.",
        },
      };
    }
  }

  const url = `${deps.siteUrl.replace(/\/$/, "")}/report?d=${input.payload}`;
  let emailState: LeadSuccess["email"] = "skipped";

  if (!duplicate) {
    try {
      emailState = await deps.email.send(
        lead.source === "price_alerts"
          ? buildPriceAlertEmail(lead, url)
          : buildReportEmail(lead, {
              url,
              monthlySaving: report.monthlySaving,
              annualSaving: report.annualSaving,
              currentMonthly: report.currentMonthlyCost,
              optimisedMonthly: report.optimisedMonthlyCost,
            }),
      );
    } catch {
      // The lead is stored; a failed send is worth telling the user about, but
      // it must not lose the report link they already have on screen.
      return {
        status: 200,
        body: {
          ok: true,
          duplicate: false,
          email: "skipped",
          message:
            "Report saved, but the confirmation email could not be sent. The link on this page works.",
        },
      };
    }
  }

  return {
    status: 200,
    body: {
      ok: true,
      duplicate,
      email: emailState,
      message: duplicate
        ? "This report is already saved for that email."
        : lead.source === "price_alerts" && emailState !== "sent"
          ? "Alert saved. This deployment logs emails instead of sending them, so nothing will arrive in your inbox."
          : lead.source === "price_alerts"
            ? "You are on the list. We will email you when a price changes for your stack."
            : emailState === "sent"
          ? "Report saved. Check your inbox for the link."
          : "Report saved. This deployment logs emails instead of sending them, so nothing will arrive in your inbox.",
    },
  };
}
