"use client";

import { useState } from "react";
import { SPEND_BANDS, SPEND_BAND_LABELS } from "@/lib/leads/schema";
import { formatUsd } from "@/lib/format";

/**
 * Lead capture. Email is asked for only after the results are on screen, which
 * is the brief's rule. The response says whether the email was actually sent or
 * only logged by this deployment, and the UI repeats that honestly.
 */
export default function LeadCapture(props: {
  payload: string;
  monthlySaving: number;
  meterlineWorthy: boolean;
}) {
  const { payload, monthlySaving, meterlineWorthy } = props;
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [spendBand, setSpendBand] = useState<(typeof SPEND_BANDS)[number]>("not_sure");
  const [wantsCall, setWantsCall] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, company, role, spendBand, wantsCall, payload, website }),
      });
      const body = (await response.json()) as { ok: boolean; message?: string };
      setResult({
        ok: body.ok,
        message: body.message ?? (body.ok ? "Report saved." : "That did not work. Try again."),
      });
    } catch {
      setResult({
        ok: false,
        message: "Could not reach the server. The report link on this page still works.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (result?.ok) {
    return (
      <section className="card border-accent-500/30 bg-accent-500/[0.06] p-5" aria-live="polite">
        <h2 className="text-base font-semibold text-white">Saved</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{result.message}</p>
        <p className="mt-2 text-xs text-slate-400">
          You can keep using the link on this page. It does not need an account.
        </p>
      </section>
    );
  }

  return (
    <section className="card p-5" aria-labelledby="lead-heading">
      <h2 id="lead-heading" className="text-base font-semibold text-white">
        Keep this report
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
        We will email you the link so you can come back to it. No account, no newsletter unless you
        ask.{" "}
        {monthlySaving > 0
          ? `This report found ${formatUsd(monthlySaving)} a month.`
          : "This report says you are already efficient."}
      </p>

      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="lead-email">
            Email
          </label>
          <input
            id="lead-email"
            className="field"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
          />
        </div>

        <div>
          <label className="label" htmlFor="lead-company">
            Company <span className="normal-case text-slate-500">(optional)</span>
          </label>
          <input
            id="lead-company"
            className="field"
            maxLength={120}
            value={company}
            onChange={(event) => setCompany(event.target.value)}
          />
        </div>

        <div>
          <label className="label" htmlFor="lead-role">
            Role <span className="normal-case text-slate-500">(optional)</span>
          </label>
          <input
            id="lead-role"
            className="field"
            maxLength={80}
            value={role}
            onChange={(event) => setRole(event.target.value)}
            placeholder="Founding engineer"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="label" htmlFor="lead-spend">
            Monthly LLM spend <span className="normal-case text-slate-500">(optional)</span>
          </label>
          <select
            id="lead-spend"
            className="field"
            value={spendBand}
            onChange={(event) => setSpendBand(event.target.value as (typeof SPEND_BANDS)[number])}
          >
            {SPEND_BANDS.map((band) => (
              <option key={band} value={band}>
                {SPEND_BAND_LABELS[band]}
              </option>
            ))}
          </select>
        </div>

        {meterlineWorthy ? (
          <div className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-accent-500/30 bg-accent-500/[0.06] p-3">
            <input
              id="lead-call"
              type="checkbox"
              className="mt-1 h-4 w-4 accent-teal-400"
              checked={wantsCall}
              onChange={(event) => setWantsCall(event.target.checked)}
            />
            <label htmlFor="lead-call" className="text-sm text-slate-300">
              At this size, a 20-minute call about committed capacity is usually worth it. Tick here
              and Meterline will reach out.
            </label>
          </div>
        ) : null}

        {/* Honeypot: hidden from people, filled by bots. */}
        <div className="absolute -left-[9999px]" aria-hidden="true">
          <label htmlFor="lead-website">Website</label>
          <input
            id="lead-website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>

        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary" disabled={busy || email.trim().length === 0}>
            {busy ? "Saving…" : "Email me the report"}
          </button>
          <p className="text-xs text-slate-400">
            We store your email with the report it belongs to. The public link never shows it.
          </p>
        </div>
      </form>

      <div aria-live="polite">
        {result && !result.ok ? (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
            {result.message}
          </p>
        ) : null}
      </div>
    </section>
  );
}
