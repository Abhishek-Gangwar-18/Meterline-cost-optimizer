"use client";

import { useState } from "react";

/**
 * The honest alternative when there is no saving to find: an alert for when the
 * maths changes. Same endpoint as lead capture, different source, so the two
 * intents never overwrite each other in the store.
 */
export default function PriceAlertSignup({ payload }: { payload: string }) {
  const [email, setEmail] = useState("");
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
        body: JSON.stringify({ email, payload, source: "price_alerts", website }),
      });
      const body = (await response.json()) as { ok: boolean; message?: string };
      setResult({
        ok: body.ok,
        message: body.message ?? (body.ok ? "You are on the list." : "That did not work. Try again."),
      });
    } catch {
      setResult({ ok: false, message: "Could not reach the server. Try again in a moment." });
    } finally {
      setBusy(false);
    }
  }

  if (result?.ok) {
    return (
      <p className="mt-4 rounded-lg border border-accent-500/30 bg-accent-500/[0.08] px-3 py-2 text-sm text-slate-200" aria-live="polite">
        {result.message}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-2 sm:flex-row" noValidate>
      <label className="sr-only" htmlFor="alert-email">
        Email for price-drop alerts
      </label>
      <input
        id="alert-email"
        className="field mt-0 sm:max-w-xs"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        maxLength={254}
        placeholder="you@company.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label htmlFor="alert-website">Website</label>
        <input
          id="alert-website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>
      <button type="submit" className="btn-ghost" disabled={busy || email.trim().length === 0}>
        {busy ? "Saving…" : "Tell me when prices drop"}
      </button>
      <div aria-live="polite">
        {result && !result.ok ? <p className="text-sm text-amber-200">{result.message}</p> : null}
      </div>
    </form>
  );
}
