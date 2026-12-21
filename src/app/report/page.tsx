import Link from "next/link";
import type { Metadata } from "next";
import ResultsView from "@/components/ResultsView";
import { optimise } from "@/lib/engine";
import { decodeWorkload } from "@/lib/workload";
import { formatLongDate, formatUsd } from "@/lib/format";
import { PRICES_CHECKED_AT } from "@/lib/models";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const workload = params.d ? decodeWorkload(params.d) : null;
  if (!workload) {
    return { title: "Your LLM cost report — Meterline" };
  }

  const report = optimise(workload);
  const title = report.alreadyEfficient
    ? "This LLM workload is already close to the floor — Meterline"
    : `${formatUsd(report.monthlySaving)}/month of LLM savings — Meterline`;
  const description = `${formatUsd(report.currentMonthlyCost)}/month today, ${formatUsd(
    report.optimisedMonthlyCost,
  )}/month optimised across ${report.lines.length} workload ${
    report.lines.length === 1 ? "line" : "lines"
  }. Priced against published rates on ${formatLongDate(PRICES_CHECKED_AT)}.`;
  const image = `/api/og?d=${params.d}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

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

  return <ResultsView report={optimise(workload)} payload={params.d} />;
}
