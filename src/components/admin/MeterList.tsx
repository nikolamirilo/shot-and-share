import { cx } from "@/utils/cx";

export interface MeterRow {
  key: string;
  label: string;
  /** Under the label: "3 events". */
  detail: string;
  /** 0 to 1. */
  share: number;
  /** After the bar: "42%". */
  figure: string;
  /** Read out in place of the bar. */
  description: string;
}

export function MeterList({ rows }: { rows: MeterRow[] }) {
  return (
    <ul className="space-y-4">
      {rows.map((row) => (
        <li
          key={row.key}
          className="grid grid-cols-[minmax(0,7.5rem)_1fr_3rem] items-center gap-3 sm:gap-4"
        >
          <div className="min-w-0">
            <p className="text-small font-semibold">{row.label}</p>
            <p className="text-[0.8125rem] text-ash">{row.detail}</p>
          </div>
          <div
            role="img"
            aria-label={row.description}
            className="h-2 overflow-hidden rounded-full bg-rose-soft/60"
          >
            <div
              // A share too small to draw still shows as a dot.
              className={cx(
                "h-full rounded-full bg-claret",
                row.share > 0 && "min-w-2",
              )}
              style={{ width: `${Math.min(1, Math.max(0, row.share)) * 100}%` }}
            />
          </div>
          <p className="text-right text-small font-semibold tabular-nums">
            {row.figure}
          </p>
        </li>
      ))}
    </ul>
  );
}
