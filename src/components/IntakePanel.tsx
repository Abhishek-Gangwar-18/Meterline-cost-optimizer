"use client";

import { useState } from "react";
import LineEditor from "./LineEditor";
import type { WorkloadLine } from "@/lib/types";

const MAX_CHARS = 1200;

interface Review {
  lines: WorkloadLine[];
  inferred: Record<string, string[]>;
  provider: string;
  model: string;
  notes: string[];
  retried: boolean;
}

/**
 * Plain-English intake. The model only proposes a workload; nothing is priced
 * until the user has seen and edited the fields. Every failure mode ends in the
 * same place: a clear message and the manual form, which is always on the page.
 */
export default function IntakePanel({ onApply }: { onApply: (lines: WorkloadLine[]) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function extract(event: React.FormEvent) {
    event.preventDefault();
    if (busy || text.trim().length === 0) return;
    setBusy(true);
    setMessage(null);
    setReview(null);
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const body = (await response.json()) as
        | (Review & { ok: true; spend?: { spentUsd: number; capUsd: number } })
        | { ok: false; message?: string };
      if (body.ok) {
        setReview(body);
      } else {
        setMessage(body.message ?? "That did not work. The manual form below still does.");
      }
    } catch {
      setMessage("Could not reach the intake service. The manual form below still works.");
    } finally {
      setBusy(false);
    }
  }

  function updateReviewLine(id: string, patch: Partial<WorkloadLine>) {
    setReview((current) =>
      current
        ? { ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, ...patch } : line)) }
        : current,
    );
  }

  function apply() {
    if (!review) return;
    onApply(review.lines);
    setReview(null);
    setText("");
    setMessage("Lines added below. Check them, then calculate.");
  }

  return (
    <section className="card border-white/15 p-5" aria-labelledby="intake-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="intake-heading" className="text-base font-semibold text-white">
          Describe it in plain English
        </h2>
        <span className="text-xs text-slate-400">Optional · review before anything is priced</span>
      </div>
      <p className="mt-1.5 text-sm text-slate-400">
        One or two sentences is enough. We turn them into workload lines, mark every value we had to
        guess, and let you fix them before the maths runs.
      </p>

      <form onSubmit={extract} className="mt-3">
        <label className="sr-only" htmlFor="intake-text">
          Describe your LLM workload
        </label>
        <textarea
          id="intake-text"
          className="field min-h-[92px] resize-y"
          maxLength={MAX_CHARS}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."
          aria-describedby="intake-hint"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p id="intake-hint" className="text-xs text-slate-400">
            {text.length}/{MAX_CHARS} characters
          </p>
          <button type="submit" className="btn-ghost" disabled={busy || text.trim().length === 0}>
            {busy ? "Reading your description…" : "Extract workload"}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {message ? (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
            {message}
          </p>
        ) : null}
      </div>

      {review ? (
        <div className="mt-5 rounded-xl border border-accent-500/30 bg-accent-500/[0.04] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Check these before we price anything</h3>
            <span className="text-xs text-slate-400">
              {review.provider === "stub"
                ? "local stub, no model called"
                : `${review.provider} · ${review.model}`}
              {review.retried ? " · repaired once" : ""}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Anything marked <span className="font-semibold text-amber-300">inferred</span> was a guess
            from your description. Correct it here and it is used exactly as you leave it.
          </p>

          <div className="mt-4 space-y-4">
            {review.lines.map((line, index) => (
              <LineEditor
                key={line.id}
                line={line}
                index={index}
                inferred={review.inferred[line.id] ?? []}
                onChange={(patch) => updateReviewLine(line.id, patch)}
              />
            ))}
          </div>

          {review.notes.length > 0 ? (
            <ul className="mt-3 space-y-1 text-xs text-slate-400">
              {review.notes.map((note) => (
                <li key={note}>· {note}</li>
              ))}
            </ul>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="btn-primary" onClick={apply}>
              Use these lines
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setReview(null);
                setMessage("Nothing applied. The manual form is below.");
              }}
            >
              Discard
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
