"use client";

import { useEffect, useRef, useState } from "react";
import IntakePanel from "./IntakePanel";
import WorkloadForm from "./WorkloadForm";
import { DEFAULT_WORKLOAD, workloadSchema } from "@/lib/workload";
import type { WorkloadLine } from "@/lib/types";

const STORAGE_KEY = "meterline.workload.v1";

/**
 * Owns the workload state: the intake panel fills it, the manual form edits it,
 * and it survives a reload through localStorage.
 */
export default function Estimator() {
  const [lines, setLines] = useState<WorkloadLine[]>(DEFAULT_WORKLOAD.lines);
  const [restored, setRestored] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = workloadSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          setLines(parsed.data.lines);
          setRestored(true);
        }
      }
    } catch {
      // A corrupt or unavailable localStorage must never block the form.
    }
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines }));
    } catch {
      // Private mode or a full quota: the form still works, it just will not persist.
    }
  }, [lines]);

  return (
    <div className="space-y-6">
      <IntakePanel onApply={(next) => setLines(next)} />
      <div>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          Or fill it in by hand
        </h3>
        <div className="mt-3">
          <WorkloadForm lines={lines} setLines={setLines} restored={restored} />
        </div>
      </div>
    </div>
  );
}
