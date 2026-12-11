"use client";

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";

import { ColumnChart, type ChartColumn } from "@/components/admin/ColumnChart";
import { cx } from "@/utils/cx";

export interface TrendSeries {
  key: string;
  /** On its tab: "Sign-ups". */
  label: string;
  /** Over its chart: "Sign-ups per month". */
  title: string;
  /** On its tab, kept short: "4", "€1.2K". */
  figure: string;
  /** In the chart's readout, in full: "€1,234.56". */
  total: string;
  columns: ChartColumn[];
  /** Shown in place of the bars when they could not be read. */
  note?: string;
}

export interface TrendGroup {
  key: string;
  /** What every series in the group spans: "Last 6 months". */
  label: string;
  footnote: string;
  series: TrendSeries[];
}

/** One number charted at a time; its tab picks which. */
export function Trends({ groups }: { groups: TrendGroup[] }) {
  const all = groups.flatMap((group) =>
    group.series.map((series) => ({ group, series })),
  );
  const [picked, setPicked] = useState(all[0]?.series.key);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  const index = Math.max(
    0,
    all.findIndex(({ series }) => series.key === picked),
  );
  const current = all[index];
  if (!current) return null;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = all.length - 1;
    const moves: Record<string, number | undefined> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next === undefined) return;

    event.preventDefault();
    const { key } = all[next].series;
    setPicked(key);
    tabs.current[key]?.focus();
  }

  return (
    <>
      <div
        role="tablist"
        aria-label="Pick a number to chart"
        className="flex flex-col gap-x-6 gap-y-4 sm:flex-row"
      >
        {groups.map((group) => (
          <div
            key={group.key}
            // Shares the row by how many tabs it holds, so every tab is one width.
            style={{ flexGrow: group.series.length, flexBasis: 0 }}
            className="min-w-0"
          >
            <p aria-hidden="true" className="eyebrow px-2.5 sm:px-3">
              {group.label}
            </p>
            <div
              className="mt-1.5 grid grid-cols-3 gap-1 sm:grid-cols-[repeat(var(--tabs),minmax(0,1fr))]"
              style={{ "--tabs": group.series.length } as CSSProperties}
            >
              {group.series.map((series) => {
                const selected = series.key === current.series.key;
                return (
                  <button
                    key={series.key}
                    ref={(node) => {
                      tabs.current[series.key] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`trend-tab-${series.key}`}
                    aria-selected={selected}
                    aria-controls="trend-panel"
                    aria-label={`${series.label}, ${series.figure}, ${group.label.toLowerCase()}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setPicked(series.key)}
                    onKeyDown={onKeyDown}
                    className={cx(
                      "min-w-0 touch-manipulation rounded-control px-2.5 py-2.5 text-left transition-colors duration-150 sm:px-3",
                      selected ? "bg-blush" : "hover:bg-linen",
                    )}
                  >
                    <span
                      className={cx(
                        "block truncate text-label leading-tight font-semibold",
                        selected ? "text-ink" : "text-ash",
                      )}
                    >
                      {series.label}
                    </span>
                    <span
                      className="mt-1.5 block truncate font-display text-[1.375rem] leading-none font-extrabold tracking-[-0.03em] tabular-nums"
                      style={{ fontStretch: "86%" }}
                    >
                      {series.figure}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div
        role="tabpanel"
        id="trend-panel"
        aria-labelledby={`trend-tab-${current.series.key}`}
        className="mt-5 border-t border-edge pt-5"
      >
        <ColumnChart
          // A fresh chart per tab, so a picked bar does not carry over.
          key={current.series.key}
          title={current.series.title}
          range={current.group.label}
          total={current.series.total}
          columns={current.series.columns}
          note={current.series.note}
          footnote={current.group.footnote}
        />
      </div>
    </>
  );
}
