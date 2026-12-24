"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import LineEditor from "./LineEditor";
import { DEFAULT_WORKLOAD, emptyLine, encodeWorkload, workloadSchema } from "@/lib/workload";
import type { WorkloadLine } from "@/lib/types";

export default function WorkloadForm(props: {
  lines: WorkloadLine[];
  setLines: React.Dispatch<React.SetStateAction<WorkloadLine[]>>;
  restored?: boolean;
}) {
  const { lines, setLines, restored } = props;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  function updateLine(id: string, patch: Partial<WorkloadLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function addLine() {
    setLines((current) => (current.length >= 12 ? current : [...current, emptyLine()]));
  }

  function removeLine(id: string) {
    setLines((current) => (current.length <= 1 ? current : current.filter((l) => l.id !== id)));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = workloadSchema.safeParse({ lines });
    if (!parsed.success) {
      setError("Some fields are out of range. Check request and token counts and try again.");
      return;
    }
    setError(null);
    router.push(`/report?d=${encodeWorkload(parsed.data)}`);
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-4">
        {lines.map((line, index) => (
          <LineEditor
            key={line.id}
            line={line}
            index={index}
            onChange={(patch) => updateLine(line.id, patch)}
            onRemove={lines.length > 1 ? () => removeLine(line.id) : undefined}
          />
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-ghost" onClick={addLine} disabled={lines.length >= 12}>
          + Add another line
        </button>
        <button
          type="button"
          className="text-xs text-slate-400 underline decoration-white/20 underline-offset-4 hover:text-slate-200"
          onClick={() => setLines(DEFAULT_WORKLOAD.lines)}
        >
          Reset to the example
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button type="submit" className="btn-primary w-full sm:w-auto">
          Calculate my savings
        </button>
        <p className="text-xs text-slate-400">
          {restored ? "Restored from this browser. " : ""}
          Your lines stay in this browser until you share the report.
        </p>
      </div>
    </form>
  );
}
