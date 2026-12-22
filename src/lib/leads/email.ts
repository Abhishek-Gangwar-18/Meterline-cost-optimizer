import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { formatLongDate, formatUsd } from "../format";
import { PRICES_CHECKED_AT } from "../models";
import type { Lead } from "./schema";

/**
 * Transactional email behind an interface.
 *
 * - LogEmailSender is the default when nothing is configured: it writes the
 *   message to the console and to DATA_DIR/outbox.jsonl and reports `logged`,
 *   never `sent`. The UI shows that distinction, so a local run cannot pretend
 *   an email went out.
 * - ResendEmailSender is the real one. Turning it on is RESEND_API_KEY plus
 *   EMAIL_FROM; no code above this file changes.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type EmailOutcome = "sent" | "logged";

export interface EmailSender {
  readonly name: string;
  send(message: EmailMessage): Promise<EmailOutcome>;
}

export class LogEmailSender implements EmailSender {
  readonly name = "log";

  constructor(private readonly dir = process.env.DATA_DIR ?? ".data") {}

  async send(message: EmailMessage): Promise<EmailOutcome> {
    const record = { ...message, loggedAt: new Date().toISOString() };
    console.info(`[email:logged] to=${message.to} subject=${message.subject}`);
    try {
      await mkdir(this.dir, { recursive: true });
      await appendFile(join(this.dir, "outbox.jsonl"), `${JSON.stringify(record)}\n`, "utf8");
    } catch {
      // Logging is best effort; the lead is already stored.
    }
    return "logged";
  }
}

export class ResendEmailSender implements EmailSender {
  readonly name = "resend";

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: EmailMessage): Promise<EmailOutcome> {
    const response = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
    if (!response.ok) {
      throw new Error(`resend responded ${response.status}`);
    }
    return "sent";
  }
}

export function emailSenderFromEnv(env: Record<string, string | undefined> = process.env): EmailSender {
  if (env.RESEND_API_KEY && env.EMAIL_FROM) {
    return new ResendEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM);
  }
  return new LogEmailSender(env.DATA_DIR);
}

export function buildPriceAlertEmail(lead: Lead, reportUrl: string): EmailMessage {
  const subject = "We'll tell you when LLM prices drop for your stack";
  const text = [
    "You asked to hear when prices change for the models in your report.",
    "",
    "We re-read every provider's pricing page and will email you when a model you use gets cheaper,",
    "or when a cheaper model clears the same quality bar.",
    "",
    `Your report: ${reportUrl}`,
    "",
    "No newsletter, no other mail. Reply if you want the alert removed.",
  ].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#0b111c">
  <p>You asked to hear when prices change for the models in your report.</p>
  <p>We re-read every provider's pricing page and will email you when a model you use gets cheaper,
  or when a cheaper model clears the same quality bar.</p>
  <p><a href="${reportUrl}">Your report</a></p>
  <p style="color:#475569;font-size:14px">No newsletter, no other mail. Reply if you want the alert removed.</p>
</div>`;
  return { to: lead.email, subject, text, html };
}

export function buildReportEmail(
  lead: Lead,
  report: { url: string; monthlySaving: number; annualSaving: number; currentMonthly: number; optimisedMonthly: number },
): EmailMessage {
  const subject =
    report.monthlySaving >= 1
      ? `Your LLM report: ${formatUsd(report.monthlySaving)}/month of savings`
      : "Your LLM cost report";

  const lines = [
    "Here is the report you asked us to keep.",
    "",
    `Today: ${formatUsd(report.currentMonthly)} per month`,
    `Optimised: ${formatUsd(report.optimisedMonthly)} per month`,
    `Saving: ${formatUsd(report.monthlySaving)} per month, ${formatUsd(report.annualSaving)} a year`,
    "",
    report.url,
    "",
    "The link is public: it carries the workload and the numbers, not your email.",
    `Prices were checked on ${formatLongDate(PRICES_CHECKED_AT)}. Reply to this message if you want to talk through it.`,
  ];

  const html = `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#0b111c">
  <p>Here is the report you asked us to keep.</p>
  <ul>
    <li>Today: <strong>${formatUsd(report.currentMonthly)}</strong> per month</li>
    <li>Optimised: <strong>${formatUsd(report.optimisedMonthly)}</strong> per month</li>
    <li>Saving: <strong>${formatUsd(report.monthlySaving)}</strong> per month, ${formatUsd(
      report.annualSaving,
    )} a year</li>
  </ul>
  <p><a href="${report.url}">Open the report</a></p>
  <p style="color:#475569;font-size:14px">The link is public: it carries the workload and the numbers,
  not your email. Prices were checked on ${formatLongDate(PRICES_CHECKED_AT)}.</p>
</div>`;

  return { to: lead.email, subject, text: lines.join("\n"), html };
}
