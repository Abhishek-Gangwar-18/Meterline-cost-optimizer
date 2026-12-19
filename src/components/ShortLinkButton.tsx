"use client";

import { useState } from "react";

/**
 * Creates a short link for a report. Short links are backed by an in-memory
 * store today, so the UI says so rather than pretending they are permanent.
 */
export default function ShortLinkButton({ payload }: { payload: string }) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [url, setUrl] = useState<string | null>(null);

  async function create() {
    setStatus("loading");
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ d: payload }),
      });
      const body = (await response.json()) as { ok: boolean; url?: string };
      if (!body.ok || !body.url) throw new Error("no url");
      setUrl(body.url);
      setStatus("done");
      try {
        await navigator.clipboard.writeText(body.url);
      } catch {
        // Clipboard can be blocked; the URL is on screen either way.
      }
    } catch {
      setStatus("error");
    }
  }

  return (
    <div>
      <button type="button" className="btn-ghost" onClick={create} disabled={status === "loading"}>
        {status === "loading" ? "Creating…" : "Get a short link"}
      </button>
      <div aria-live="polite">
        {status === "done" && url ? (
          <p className="mt-2 text-xs text-slate-400">
            Copied: <span className="break-all text-slate-200">{url}</span>
            <span className="mt-1 block">
              Temporary for now: short links are held in server memory until the database lands.
            </span>
          </p>
        ) : null}
        {status === "error" ? (
          <p className="mt-2 text-xs text-amber-300">
            Could not create a short link. The full report link above still works.
          </p>
        ) : null}
      </div>
    </div>
  );
}
