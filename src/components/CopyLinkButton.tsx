"use client";

import { useState } from "react";

export default function CopyLinkButton({ label = "Copy report link" }: { label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="btn-ghost" onClick={copy} aria-live="polite">
      {copied ? "Link copied" : label}
    </button>
  );
}
