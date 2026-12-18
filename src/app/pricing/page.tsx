import Link from "next/link";
import type { Metadata } from "next";
import { MODELS, PROVIDER_LABELS, PROVIDERS } from "@/lib/models";
import { formatUsdExact } from "@/lib/format";

export const metadata: Metadata = {
  title: "Pricing sources — Meterline",
  description: "Every price in the cost engine, with the provider page it came from.",
};

export default function PricingPage() {
  const checkedDates = Array.from(new Set(MODELS.map((m) => m.checkedAt))).sort();

  return (
    <main id="main" className="mx-auto max-w-4xl px-5 pb-16 pt-8 sm:pt-12">
      <header className="flex items-center justify-between">
        <Link className="flex items-center gap-2.5" href="/">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500 text-sm font-black text-ink-950"
          >
            M
          </span>
          <span className="text-sm font-semibold tracking-tight text-white">Meterline</span>
        </Link>
        <Link className="btn-ghost" href="/">
          Back to the optimizer
        </Link>
      </header>

      <h1 className="mt-10 text-3xl font-semibold tracking-tight text-white">
        Every price, and where it came from
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
        Prices are read from each provider&apos;s own pricing page, in USD per million tokens, and
        recorded here with the date they were checked ({checkedDates.join(", ")}). Where a provider
        does not publish a number, the engine treats that lever as unavailable rather than estimating
        it.
      </p>

      <div className="mt-8 space-y-8">
        {PROVIDERS.map((provider) => {
          const models = MODELS.filter((m) => m.provider === provider);
          if (models.length === 0) return null;
          const source = models[0]?.sourceUrl ?? "";
          return (
            <section key={provider} className="card overflow-hidden">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 px-5 py-4">
                <h2 className="text-base font-semibold text-white">{PROVIDER_LABELS[provider]}</h2>
                <a
                  className="text-xs text-accent-400 underline decoration-accent-500/40 underline-offset-4 hover:text-accent-300"
                  href={source}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  {source.replace(/^https?:\/\//, "")}
                </a>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">
                    {PROVIDER_LABELS[provider]} prices per million tokens
                  </caption>
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                      <th scope="col" className="px-5 py-2 font-medium">Model</th>
                      <th scope="col" className="px-3 py-2 font-medium">Input</th>
                      <th scope="col" className="px-3 py-2 font-medium">Output</th>
                      <th scope="col" className="px-3 py-2 font-medium">Cached in</th>
                      <th scope="col" className="px-3 py-2 font-medium">Batch</th>
                      <th scope="col" className="px-5 py-2 font-medium">Checked</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((model) => (
                      <tr key={model.id} className="border-t border-white/5 align-top">
                        <th scope="row" className="px-5 py-3 text-left font-medium text-slate-200">
                          {model.name}
                          <span className="block text-xs font-normal text-slate-400">
                            {model.modelClass} · {model.note}
                          </span>
                        </th>
                        <td className="px-3 py-3 tabular-nums text-slate-300">
                          {formatUsdExact(model.inputPerMTok)}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-slate-300">
                          {formatUsdExact(model.outputPerMTok)}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-slate-300">
                          {model.cacheReadPerMTok === null
                            ? "—"
                            : formatUsdExact(model.cacheReadPerMTok)}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-slate-300">
                          {model.batchDiscount > 0
                            ? `-${Math.round(model.batchDiscount * 100)}%`
                            : "—"}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-400">{model.checkedAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-8 card p-5">
        <h2 className="text-base font-semibold text-white">Quality tiers</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          Each model&apos;s tier comes from its score on the{" "}
          <a
            className="text-accent-400 underline decoration-accent-500/40 underline-offset-4 hover:text-accent-300"
            href="https://artificialanalysis.ai/leaderboards/models"
            rel="noreferrer noopener"
            target="_blank"
          >
            Artificial Analysis Intelligence Index
          </a>
          , read on 18 December 2026. The index is turned into a tier per task type with the
          thresholds in MODEL_TIERS.md, because &ldquo;good enough&rdquo; is a different bar for
          tagging tickets than for editing a codebase.
        </p>
      </section>
    </main>
  );
}
