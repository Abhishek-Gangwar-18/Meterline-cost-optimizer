import Link from "next/link";
import type { Metadata } from "next";
import ResultsView from "@/components/ResultsView";
import { optimise } from "@/lib/engine";
import { decodeWorkload } from "@/lib/workload";

export const metadata: Metadata = {
  title: "Your LLM cost report — Meterline",
  description:
    "What you spend now, which cheaper models would do the job, and what each pricing lever is worth.",
};

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}) {
  const params = await searchParams;
  const workload = params.d ? decodeWorkload(params.d) : null;

  if (!workload) {
    return (
      <main id="main" className="mx-auto max-w-2xl px-5 py-24">
        <h1 className="text-2xl font-semibold text-white">That report link did not decode</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          The link carries the workload inside it, so a truncated or edited link cannot be priced.
          Start from the form and the link will be regenerated.
        </p>
        <Link className="btn-primary mt-6" href="/">
          Build a report
        </Link>
      </main>
    );
  }

  return <ResultsView report={optimise(workload)} />;
}
