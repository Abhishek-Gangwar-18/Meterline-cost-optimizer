import { ImageResponse } from "next/og";
import { decodeWorkload } from "@/lib/workload";
import { optimise } from "@/lib/engine";
import { formatLongDate, formatUsd } from "@/lib/format";
import { PRICES_CHECKED_AT } from "@/lib/models";

export const runtime = "nodejs";

/**
 * The link preview. It is generated from the same payload the report page uses,
 * so the number in the card is the number on the page. This is the growth loop:
 * a shared report shows the saving before anyone clicks.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const payload = url.searchParams.get("d") ?? "";
  const workload = payload ? decodeWorkload(payload) : null;
  const report = workload ? optimise(workload) : null;

  const monthly = report?.monthlySaving ?? 0;
  const annual = report?.annualSaving ?? 0;
  const share = report ? Math.round(report.savingsShare * 100) : 0;
  const headline = report
    ? report.alreadyEfficient
      ? "Already close to the floor"
      : `${formatUsd(monthly)}/month of LLM spend, found`
    : "Find the floor on your LLM bill";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#070b12",
          padding: "64px 72px",
          color: "#e2e8f0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "#2dd4bf",
              color: "#070b12",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
              fontWeight: 800,
            }}
          >
            M
          </div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 600, letterSpacing: -0.5 }}>
            Meterline
          </div>
          <div
            style={{
              display: "flex",
              marginLeft: 8,
              padding: "6px 14px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.18)",
              fontSize: 18,
              color: "#94a3b8",
            }}
          >
            LLM cost report
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 30, color: "#5eead4", letterSpacing: 1 }}>
            ANNUAL SAVING
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 132,
              fontWeight: 700,
              letterSpacing: -4,
              lineHeight: 1.05,
              color: "#2dd4bf",
            }}
          >
            {formatUsd(annual)}
          </div>
          <div style={{ display: "flex", fontSize: 34, color: "#cbd5e1", marginTop: 8 }}>
            {headline}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#94a3b8" }}>
          <div style={{ display: "flex" }}>
            {report
              ? `${formatUsd(report.currentMonthlyCost)}/mo now → ${formatUsd(report.optimisedMonthlyCost)}/mo optimised (${share}% lower)`
              : "Price a workload against 21 models in six providers"}
          </div>
          <div style={{ display: "flex" }}>Prices checked {formatLongDate(PRICES_CHECKED_AT)}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
