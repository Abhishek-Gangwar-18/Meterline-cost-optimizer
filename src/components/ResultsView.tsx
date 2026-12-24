import Link from "next/link";
import CopyLinkButton from "./CopyLinkButton";
import LeadCapture from "./LeadCapture";
import PriceAlertSignup from "./PriceAlertSignup";
import ShortLinkButton from "./ShortLinkButton";
import LeverChart from "./LeverChart";
import { ASSUMPTIONS } from "@/lib/engine";
import { PRICES_CHECKED_AT } from "@/lib/models";
import { formatLongDate, formatNumber, formatPercent, formatUsd } from "@/lib/format";
import { QUALITY_LABELS, TASK_LABELS, TIER_LABELS } from "@/lib/tiers";
import type { Report } from "@/lib/types";

function Stat(props: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <div
      className={
        props.accent
          ? "card border-accent-500/30 bg-accent-500/[0.07] p-5"
          : "card p-5"
      }
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{props.label}</p>
      <p
        className={
          props.accent
            ? "mt-2 text-3xl font-semibold tracking-tight text-accent-400 sm:text-4xl"
            : "mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl"
        }
      >
        {props.value}
      </p>
      {props.hint ? <p className="mt-1 text-xs text-slate-400">{props.hint}</p> : null}
    </div>
  );
}

export default function ResultsView({
  report,
  payload,
}: {
  report: Report;
  payload?: string;
}) {
  return (
    <main id="main" className="mx-auto max-w-4xl px-5 pb-16 pt-8 sm:pt-12">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500 text-sm font-black text-ink-950"
          >
            M
          </span>
          <span className="text-sm font-semibold tracking-tight text-white">Meterline</span>
          <span className="chip">Cost report</span>
        </div>
        <Link className="btn-ghost" href="/">
          Edit workload
        </Link>
      </header>

      <section className="mt-10">
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          {report.alreadyEfficient
            ? "You are already close to the floor."
            : `${formatUsd(report.monthlySaving)} a month is sitting in your LLM bill.`}
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {report.lines.length} workload {report.lines.length === 1 ? "line" : "lines"} priced against
          current list rates, checked {formatLongDate(PRICES_CHECKED_AT)}. All arithmetic, no
          estimates.
        </p>
      </section>

      <section className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="Headline numbers">
        <Stat label="You spend now" value={formatUsd(report.currentMonthlyCost)} hint="per month, at list prices" />
        <Stat
          label="Optimised spend"
          value={formatUsd(report.optimisedMonthlyCost)}
          hint={`${formatPercent(report.savingsShare)} lower`}
        />
        <Stat
          label="Annual saving"
          value={formatUsd(report.annualSaving)}
          hint={`${formatUsd(report.monthlySaving)} per month`}
          accent
        />
      </section>

      {report.alreadyEfficient ? (
        <section className="mt-6 card border-amber-400/25 bg-amber-400/[0.06] p-5">
          <h2 className="text-sm font-semibold text-amber-200">
            There is no meaningful saving here today
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-amber-100/80">
            Your workload is already within {formatUsd(ASSUMPTIONS.honestSavingsFloor)} a month of
            the cheapest defensible setup we can find. We would rather tell you that than invent a
            saving. The numbers below show the levers we checked and what each one was worth.
          </p>
          <p className="mt-3 text-sm text-amber-100/80">
            The thing that can still change your bill is a price change. Leave an email and we will
            tell you when a model in your stack gets cheaper.
          </p>
          {payload ? <PriceAlertSignup payload={payload} /> : null}
        </section>
      ) : null}

      {report.meterlineWorthy ? (
        <section className="mt-6 card border-accent-500/40 bg-accent-500/[0.08] p-5">
          <h2 className="text-sm font-semibold text-white">
            At this size, committed capacity is worth a conversation
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
            Meterline sells committed API capacity at a flat 20% off list. On this workload that is
            the last {formatUsd(report.leverTotals.find((lever) => lever.id === "committed")?.monthlySaving ?? 0)}
            /month of the saving above. The other levers you can take to your current provider
            today.
          </p>
        </section>
      ) : null}

      <section className="mt-10 space-y-4" aria-labelledby="lines-heading">
        <h2 id="lines-heading" className="text-lg font-semibold text-white">
          Line by line
        </h2>
        {report.lines.map((line) => (
          <article key={line.line.id} className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">{line.line.label}</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="chip">{TASK_LABELS[line.line.taskType]}</span>
                  <span className="chip">{QUALITY_LABELS[line.line.quality]}</span>
                  <span className="chip">{formatNumber(line.line.requestsPerMonth)} req/mo</span>
                  <span className="chip">
                    {formatNumber(line.line.avgInputTokens)} in / {formatNumber(line.line.avgOutputTokens)} out
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-slate-400">Saving</p>
                <p className="text-xl font-semibold tabular-nums text-accent-400">
                  {formatUsd(line.monthlySaving)}
                  <span className="text-xs font-normal text-slate-400">/mo</span>
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-xs uppercase tracking-wide text-slate-400">Today</p>
                <p className="mt-1 text-sm font-medium text-white">{line.currentModel.name}</p>
                <p className="text-sm tabular-nums text-slate-300">
                  {formatUsd(line.currentMonthlyCost)}/mo
                </p>
              </div>
              <div aria-hidden="true" className="hidden items-center px-1 text-accent-400 sm:flex">
                →
              </div>
              <div className="rounded-xl border border-accent-500/30 bg-accent-500/[0.06] p-3">
                <p className="text-xs uppercase tracking-wide text-accent-400/90">Recommended</p>
                <p className="mt-1 text-sm font-medium text-white">{line.targetModel.name}</p>
                <p className="text-sm tabular-nums text-slate-300">
                  {formatUsd(line.optimisedMonthlyCost)}/mo
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-300">{line.reason}</p>

            <ul className="mt-3 space-y-1.5 text-sm">
              {line.levers.map((lever) => (
                <li key={lever.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span className={lever.applied ? "text-slate-200" : "text-slate-400"}>
                    {lever.applied ? "✓" : "–"} {lever.label}
                  </span>
                  <span
                    className={
                      lever.applied
                        ? "tabular-nums text-accent-400"
                        : "tabular-nums text-slate-400"
                    }
                  >
                    {lever.applied ? `${formatUsd(lever.monthlySaving)}/mo` : "no saving"}
                  </span>
                  <span className="text-xs text-slate-400">{lever.note}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">
                  Top three model options for {line.line.label}, cheapest first. Costs are list prices before caching, batch and routing.
                </caption>
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                    <th scope="col" className="pb-2 pr-3 font-medium">Model</th>
                    <th scope="col" className="pb-2 pr-3 font-medium">Tier</th>
                    <th scope="col" className="pb-2 pr-3 font-medium">List cost / mo</th>
                    <th scope="col" className="pb-2 font-medium">Trade-off</th>
                  </tr>
                </thead>
                <tbody>
                  {line.options.map((option) => (
                    <tr key={option.model.id} className="border-t border-white/5 align-top">
                      <td className="py-2 pr-3 text-slate-200">
                        {option.model.name}
                        {option.model.id === line.currentModel.id ? (
                          <span className="ml-1 text-xs text-slate-400">(today)</span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3 text-slate-400">{TIER_LABELS[option.tier]}</td>
                      <td className="py-2 pr-3 tabular-nums text-slate-300">
                        {formatUsd(option.monthlyCost)}
                      </td>
                      <td className="py-2 text-xs leading-relaxed text-slate-400">
                        {option.tradeoff}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-2" aria-labelledby="levers-heading">
        <div className="card p-5">
          <h2 id="levers-heading" className="text-base font-semibold text-white">
            Where the money comes from
          </h2>
          <div className="mt-4">
            <LeverChart items={report.leverTotals} />
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-base font-semibold text-white">Assumptions we are making</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-400">
            <li>
              Committed capacity is a flat {Math.round(ASSUMPTIONS.committedDiscount * 100)}% off
              list, applied last. It needs a Meterline commitment.
            </li>
            <li>
              Routing assumes {Math.round(ASSUMPTIONS.routingEasyShare * 100)}% of traffic is simple
              enough for one quality tier lower, and the rest stays where it is.
            </li>
            <li>
              Cache writes are counted per cache window: Anthropic&apos;s 5-minute cache is rewritten
              up to 8,640 times a month, OpenAI&apos;s 30-minute cache up to 1,440 times. That is why
              caching can lose money on low-volume lines.
            </li>
            <li>
              Baseline is standard, uncached list pricing. Batch only applies where the provider
              publishes a discount for the model.
            </li>
            <li>
              Prices and benchmark scores were read on {formatLongDate(PRICES_CHECKED_AT)}.{" "}
              <Link className="underline decoration-white/20 underline-offset-4 hover:text-slate-200" href="/pricing">
                Every source
              </Link>
              .
            </li>
          </ul>
        </div>
      </section>

      {payload ? (
        <div className="mt-10">
          <LeadCapture
            payload={payload}
            monthlySaving={report.monthlySaving}
            meterlineWorthy={report.meterlineWorthy}
          />
        </div>
      ) : null}

      <section className="mt-10 card p-5" aria-labelledby="share-heading">
        <h2 id="share-heading" className="text-base font-semibold text-white">
          Share this report
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          This page is the report: the link carries your workload and the numbers, nothing else.
          There is no email on it, and no login to see it.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <CopyLinkButton />
          {payload ? <ShortLinkButton payload={payload} /> : null}
          <Link className="btn-ghost" href="/">
            Run another estimate
          </Link>
        </div>
      </section>

      <footer className="mt-12 border-t border-white/10 pt-6 text-xs text-slate-400">
        <p>
          Meterline sells committed API capacity at a discount and routes each request to the
          cheapest model that can handle it. This tool is free and does not need an account.
        </p>
      </footer>
    </main>
  );
}
