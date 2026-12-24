import Link from "next/link";
import Estimator from "@/components/Estimator";
import { MODELS, PRICES_CHECKED_AT, PROVIDERS } from "@/lib/models";
import { formatLongDate } from "@/lib/format";

export default function HomePage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-5 pb-16 pt-8 sm:pt-12">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500 text-sm font-black text-ink-950"
          >
            M
          </span>
          <span className="text-sm font-semibold tracking-tight text-white">Meterline</span>
          <span className="chip">Cost Optimizer</span>
        </div>
        <span className="hidden text-xs text-slate-400 sm:block">
          {MODELS.length} models · {PROVIDERS.length} providers · prices checked {formatLongDate(PRICES_CHECKED_AT)}
        </span>
      </header>

      <section className="mt-12 sm:mt-16">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-400">
          Free · no login · one minute
        </p>
        <h1 className="mt-3 max-w-2xl text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl">
          Find the floor on your LLM bill.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">
          Describe what you run today. We price it against {MODELS.length} current models, apply the
          five levers most teams miss, and show what you could stop paying this month.
        </p>
      </section>

      <section className="mt-10" aria-labelledby="workload-heading">
        <div className="flex items-baseline justify-between">
          <h2 id="workload-heading" className="text-lg font-semibold text-white">
            Your workload
          </h2>
          <p className="text-xs text-slate-400">One line per job</p>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Add a line for each distinct job: a chat assistant and a nightly tagging job are two
          lines, because they have different answers.
        </p>
        <div className="mt-5">
          <Estimator />
        </div>
      </section>

      <section className="mt-12 grid gap-4 sm:grid-cols-3" aria-label="What this does">
        {[
          {
            title: "Deterministic maths",
            body: "Every dollar is arithmetic over published prices, not a model's guess. Same inputs, same answer, every time.",
          },
          {
            title: "Quality, not just price",
            body: "Each model is placed in a tier per task type using a public benchmark, so a cheap model is never recommended for work it cannot do.",
          },
          {
            title: "Honest about levers",
            body: "Caching on a model you replaced is not a saving. Levers are applied in order and the overlap is removed, not double counted.",
          },
        ].map((item) => (
          <div key={item.title} className="card p-4">
            <h3 className="text-sm font-semibold text-white">{item.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{item.body}</p>
          </div>
        ))}
      </section>

      <footer className="mt-14 border-t border-white/10 pt-6 text-xs text-slate-400">
        <p>
          Prices come from each provider&apos;s own pricing page and were checked on{" "}
          {formatLongDate(PRICES_CHECKED_AT)}. Quality tiers use the Artificial Analysis Intelligence
          Index.{" "}
          <Link className="underline decoration-white/20 underline-offset-4 hover:text-slate-300" href="/pricing">
            See every source
          </Link>
          .
        </p>
      </footer>
    </main>
  );
}
