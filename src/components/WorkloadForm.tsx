"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MODELS, PROVIDER_LABELS, PROVIDERS, modelsByProvider } from "@/lib/models";
import { QUALITY_LABELS, TASK_LABELS } from "@/lib/tiers";
import {
  DEFAULT_WORKLOAD,
  QUALITY_LEVELS,
  TASK_TYPES,
  emptyLine,
  encodeWorkload,
  workloadSchema,
} from "@/lib/workload";
import type { QualityRequirement, TaskType, Workload, WorkloadLine } from "@/lib/types";

const STORAGE_KEY = "meterline.workload.v1";

function NumberField(props: {
  id: string;
  label: string;
  value: number;
  hint?: string;
  onChange: (value: number) => void;
}) {
  const { id, label, value, hint, onChange } = props;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="field tabular-nums"
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        value={Number.isFinite(value) ? value : 0}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const next = Number(event.target.value);
          onChange(Number.isFinite(next) && next >= 0 ? Math.round(next) : 0);
        }}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-slate-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function ShareField(props: {
  id: string;
  label: string;
  value: number;
  hint: string;
  onChange: (value: number) => void;
}) {
  const { id, label, value, hint, onChange } = props;
  const percent = Math.round(value * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label className="label" htmlFor={id}>
          {label}
        </label>
        <span className="text-xs font-semibold tabular-nums text-accent-400">{percent}%</span>
      </div>
      <input
        id={id}
        className="mt-2 w-full"
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className="mt-1 text-xs text-slate-400">
        {hint}
      </p>
    </div>
  );
}

export default function WorkloadForm() {
  const router = useRouter();
  const [lines, setLines] = useState<WorkloadLine[]>(DEFAULT_WORKLOAD.lines);
  const [error, setError] = useState<string | null>(null);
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

  function updateLine<K extends keyof WorkloadLine>(id: string, key: K, value: WorkloadLine[K]) {
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, [key]: value } : line)),
    );
  }

  function addLine() {
    setLines((current) => (current.length >= 12 ? current : [...current, emptyLine()]));
  }

  function removeLine(id: string) {
    setLines((current) => (current.length <= 1 ? current : current.filter((l) => l.id !== id)));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const workload: Workload = { lines };
    const parsed = workloadSchema.safeParse(workload);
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
        {lines.map((line, index) => {
          const provider = MODELS.find((m) => m.id === line.modelId)?.provider ?? "openai";
          const fieldId = (name: string) => `${name}-${line.id}`;
          return (
            <fieldset key={line.id} className="card p-5">
              <legend className="sr-only">Workload line {index + 1}</legend>
              <div className="flex flex-wrap items-center gap-3">
                <span className="chip">Line {index + 1}</span>
                <div className="min-w-[180px] flex-1">
                  <label className="sr-only" htmlFor={fieldId("label")}>
                    Name this line
                  </label>
                  <input
                    id={fieldId("label")}
                    className="field mt-0"
                    value={line.label}
                    maxLength={80}
                    onChange={(event) => updateLine(line.id, "label", event.target.value)}
                    placeholder="e.g. Support chat"
                  />
                </div>
                {lines.length > 1 ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-slate-400 underline decoration-white/20 underline-offset-4 hover:text-slate-200"
                    onClick={() => removeLine(line.id)}
                  >
                    Remove
                  </button>
                ) : null}
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={fieldId("provider")}>
                    Provider
                  </label>
                  <select
                    id={fieldId("provider")}
                    className="field"
                    value={provider}
                    onChange={(event) => {
                      const first = modelsByProvider(event.target.value as typeof provider)[0];
                      if (first) updateLine(line.id, "modelId", first.id);
                    }}
                  >
                    {PROVIDERS.map((id) => (
                      <option key={id} value={id}>
                        {PROVIDER_LABELS[id]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={fieldId("model")}>
                    Model
                  </label>
                  <select
                    id={fieldId("model")}
                    className="field"
                    value={line.modelId}
                    onChange={(event) => updateLine(line.id, "modelId", event.target.value)}
                  >
                    {modelsByProvider(provider).map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <NumberField
                  id={fieldId("requests")}
                  label="Requests / month"
                  value={line.requestsPerMonth}
                  onChange={(value) => updateLine(line.id, "requestsPerMonth", value)}
                />
                <NumberField
                  id={fieldId("input")}
                  label="Avg input tokens"
                  value={line.avgInputTokens}
                  onChange={(value) => updateLine(line.id, "avgInputTokens", value)}
                />
                <NumberField
                  id={fieldId("output")}
                  label="Avg output tokens"
                  value={line.avgOutputTokens}
                  onChange={(value) => updateLine(line.id, "avgOutputTokens", value)}
                />
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={fieldId("task")}>
                    Task type
                  </label>
                  <select
                    id={fieldId("task")}
                    className="field"
                    value={line.taskType}
                    onChange={(event) =>
                      updateLine(line.id, "taskType", event.target.value as TaskType)
                    }
                  >
                    {TASK_TYPES.map((task) => (
                      <option key={task} value={task}>
                        {TASK_LABELS[task]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={fieldId("quality")}>
                    Quality requirement
                  </label>
                  <select
                    id={fieldId("quality")}
                    className="field"
                    value={line.quality}
                    onChange={(event) =>
                      updateLine(line.id, "quality", event.target.value as QualityRequirement)
                    }
                  >
                    {QUALITY_LEVELS.map((quality) => (
                      <option key={quality} value={quality}>
                        {QUALITY_LABELS[quality]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <ShareField
                  id={fieldId("prefix")}
                  label="Repeated prefix"
                  value={line.prefixShare}
                  hint="Share of input that is the same every call: system prompt, shared context, retrieved docs."
                  onChange={(value) => updateLine(line.id, "prefixShare", value)}
                />
                <ShareField
                  id={fieldId("batch")}
                  label="Can wait 24h"
                  value={line.batchableShare}
                  hint="Share of requests with no human waiting, e.g. nightly tagging or backfills."
                  onChange={(value) => updateLine(line.id, "batchableShare", value)}
                />
              </div>
            </fieldset>
          );
        })}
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
        <p role="alert" className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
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
