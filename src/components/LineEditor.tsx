"use client";

import { MODELS, PROVIDER_LABELS, PROVIDERS, modelsByProvider } from "@/lib/models";
import { QUALITY_LABELS, TASK_LABELS } from "@/lib/tiers";
import { QUALITY_LEVELS, TASK_TYPES } from "@/lib/workload";
import type { QualityRequirement, TaskType, WorkloadLine } from "@/lib/types";

function InferredBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-1.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
      inferred
    </span>
  );
}

function NumberField(props: {
  id: string;
  label: string;
  value: number;
  inferred?: boolean;
  onChange: (value: number) => void;
}) {
  const { id, label, value, inferred, onChange } = props;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
        <InferredBadge show={Boolean(inferred)} />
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
      />
    </div>
  );
}

function ShareField(props: {
  id: string;
  label: string;
  value: number;
  hint: string;
  inferred?: boolean;
  onChange: (value: number) => void;
}) {
  const { id, label, value, hint, inferred, onChange } = props;
  const percent = Math.round(value * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label className="label" htmlFor={id}>
          {label}
          <InferredBadge show={Boolean(inferred)} />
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

export default function LineEditor(props: {
  line: WorkloadLine;
  index: number;
  inferred?: string[];
  onChange: (patch: Partial<WorkloadLine>) => void;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const { line, index, inferred = [], onChange, onRemove, removeLabel = "Remove" } = props;
  const provider = MODELS.find((m) => m.id === line.modelId)?.provider ?? "openai";
  const id = (name: string) => `${name}-${line.id}`;
  const wasInferred = (field: string) => inferred.includes(field);

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="chip">Line {index + 1}</span>
        <div className="min-w-[180px] flex-1">
          <label className="sr-only" htmlFor={id("label")}>
            Name this line
          </label>
          <input
            id={id("label")}
            className="field mt-0"
            value={line.label}
            maxLength={80}
            onChange={(event) => onChange({ label: event.target.value })}
            placeholder="e.g. Support chat"
          />
        </div>
        {wasInferred("label") ? <InferredBadge show /> : null}
        {onRemove ? (
          <button
            type="button"
            className="text-xs font-medium text-slate-400 underline decoration-white/20 underline-offset-4 hover:text-slate-200"
            onClick={onRemove}
          >
            {removeLabel}
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={id("provider")}>
            Provider
          </label>
          <select
            id={id("provider")}
            className="field"
            value={provider}
            onChange={(event) => {
              const first = modelsByProvider(event.target.value as typeof provider)[0];
              if (first) onChange({ modelId: first.id });
            }}
          >
            {PROVIDERS.map((providerId) => (
              <option key={providerId} value={providerId}>
                {PROVIDER_LABELS[providerId]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={id("model")}>
            Model
            <InferredBadge show={wasInferred("modelId")} />
          </label>
          <select
            id={id("model")}
            className="field"
            value={line.modelId}
            onChange={(event) => onChange({ modelId: event.target.value })}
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
          id={id("requests")}
          label="Requests / month"
          value={line.requestsPerMonth}
          inferred={wasInferred("requestsPerMonth")}
          onChange={(value) => onChange({ requestsPerMonth: value })}
        />
        <NumberField
          id={id("input")}
          label="Avg input tokens"
          value={line.avgInputTokens}
          inferred={wasInferred("avgInputTokens")}
          onChange={(value) => onChange({ avgInputTokens: value })}
        />
        <NumberField
          id={id("output")}
          label="Avg output tokens"
          value={line.avgOutputTokens}
          inferred={wasInferred("avgOutputTokens")}
          onChange={(value) => onChange({ avgOutputTokens: value })}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={id("task")}>
            Task type
            <InferredBadge show={wasInferred("taskType")} />
          </label>
          <select
            id={id("task")}
            className="field"
            value={line.taskType}
            onChange={(event) => onChange({ taskType: event.target.value as TaskType })}
          >
            {TASK_TYPES.map((task) => (
              <option key={task} value={task}>
                {TASK_LABELS[task]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={id("quality")}>
            Quality requirement
            <InferredBadge show={wasInferred("quality")} />
          </label>
          <select
            id={id("quality")}
            className="field"
            value={line.quality}
            onChange={(event) => onChange({ quality: event.target.value as QualityRequirement })}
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
          id={id("prefix")}
          label="Repeated prefix"
          value={line.prefixShare}
          inferred={wasInferred("prefixShare")}
          hint="Share of input that is the same every call: system prompt, shared context, retrieved docs."
          onChange={(value) => onChange({ prefixShare: value })}
        />
        <ShareField
          id={id("batch")}
          label="Can wait 24h"
          value={line.batchableShare}
          inferred={wasInferred("batchableShare")}
          hint="Share of requests with no human waiting, e.g. nightly tagging or backfills."
          onChange={(value) => onChange({ batchableShare: value })}
        />
      </div>
    </div>
  );
}
