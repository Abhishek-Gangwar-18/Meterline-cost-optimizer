import { formatUsd } from "@/lib/format";
import type { LeverId } from "@/lib/types";

export default function LeverChart(props: {
  items: { id: LeverId; label: string; monthlySaving: number }[];
}) {
  const { items } = props;
  const max = Math.max(...items.map((item) => item.monthlySaving), 1);
  const total = items.reduce((sum, item) => sum + item.monthlySaving, 0);

  return (
    <figure className="m-0">
      <figcaption className="text-xs text-slate-400">
        Monthly saving by lever, each measured after the levers above it. Total{" "}
        {formatUsd(total)}/month.
      </figcaption>
      <ul className="mt-4 space-y-3">
        {items.map((item) => {
          const width = Math.max((item.monthlySaving / max) * 100, item.monthlySaving > 0 ? 2 : 0);
          return (
            <li key={item.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-slate-300">{item.label}</span>
                <span className="tabular-nums font-medium text-white">
                  {item.monthlySaving > 0 ? `${formatUsd(item.monthlySaving)}/mo` : "—"}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-2 rounded-full bg-accent-500"
                  style={{ width: `${width}%` }}
                  aria-hidden="true"
                />
              </div>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
