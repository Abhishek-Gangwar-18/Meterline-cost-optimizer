import Link from "next/link";
import type { Metadata } from "next";
import ResultsView from "@/components/ResultsView";
import { optimise } from "@/lib/engine";
import { decodeWorkload } from "@/lib/workload";
import { reportStore } from "@/lib/report-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LLM cost report — Meterline",
  description:
    "What this workload costs today, which cheaper models would do the job, and what each pricing lever is worth.",
};

export default async function ShortReportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const payload = await reportStore.get(slug);
  const workload = payload ? decodeWorkload(payload) : null;

  if (!workload) {
    return (
      <main id="main" className="mx-auto max-w-2xl px-5 py-24">
        <h1 className="text-2xl font-semibold text-white">This short link has expired</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Short links live in server memory for now, so they do not survive a restart. The report
          itself does: rebuild it from the same workload and the link you get back is permanent.
        </p>
        <Link className="btn-primary mt-6" href="/">
          Build a report
        </Link>
      </main>
    );
  }

  return <ResultsView report={optimise(workload)} />;
}
