"use client";

import { useState, type KeyboardEvent } from "react";

import { cx } from "@/utils/cx";

export interface ChartColumn {
  key: string;
  /** Under the bar: "30", "7 Dec", "Jul". */
  tick: string;
  /** In the readout and the table: "30 Nov to 6 Dec". */
  period: string;
  value: number;
  /** On the bar, kept short: "7", "€1.2K". */
  label: string;
  /** The full figure, where the bar's label is shortened. */
  exact?: string;
  /** Still in progress, so drawn lighter. */
  partial?: boolean;
}

/** `--bar` is the tallest bar; the rest is room for its value. */
const PLOT = "h-[calc(var(--bar)+1.5rem)]";

function periodOf(column: ChartColumn): string {
  return column.partial ? `${column.period}, so far` : column.period;
}

/**
 * The readout beside the title is the whole range until a bar is pointed at, tapped or
 * reached with the arrow keys, and that bar's own figure while it is.
 */
export function ColumnChart({
  title,
  range,
  total,
  columns,
  note,
  footnote,
}: {
  title: string;
  /** What the bars span: "Last 6 months". */
  range: string;
  /** Every column added up: "12", "€1.68". */
  total: string;
  columns: ChartColumn[];
  /** Shown in place of the bars when they could not be read. */
  note?: string;
  footnote?: string;
}) {
  const [active, setActive] = useState<number | null>(null);

  const max = Math.max(0, ...columns.map((column) => column.value));
  const shown = active === null ? undefined : columns[active];
  const last = columns.length - 1;
  const grid = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` };

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const from = active ?? last;
    const moves: Record<string, number | undefined> = {
      ArrowLeft: Math.max(0, from - 1),
      ArrowRight: Math.min(last, from + 1),
      Home: 0,
      End: last,
    };
    const next = moves[event.key];

    if (next !== undefined) {
      event.preventDefault();
      setActive(next);
    } else if (event.key === "Escape") {
      setActive(null);
    }
  }

  if (note) {
    return (
      <figure className="min-w-0 [--bar:7.5rem] sm:[--bar:9.5rem]">
        <figcaption className="text-small font-semibold">{title}</figcaption>
        <p
          className={cx(
            PLOT,
            "mt-3 flex items-center justify-center rounded-control bg-linen px-4 text-center text-label text-ash",
          )}
        >
          {note}
        </p>
      </figure>
    );
  }

  return (
    <figure className="min-w-0 [--bar:7.5rem] sm:[--bar:9.5rem]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <figcaption className="text-small font-semibold">{title}</figcaption>
        <p
          className="text-label text-ash tabular-nums"
          aria-live="polite"
          aria-atomic="true"
        >
          {shown ? periodOf(shown) : range}
          {": "}
          <span className="font-semibold text-ink">
            {shown ? (shown.exact ?? shown.label) : total}
          </span>
        </p>
      </div>

      <div
        role="group"
        aria-label={`${title}. Use the arrow keys to read each bar.`}
        tabIndex={0}
        className="mt-3 rounded-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-claret"
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          // Keyboard only: a click also focuses, and must not jump to the last bar.
          if (event.currentTarget.matches(":focus-visible")) {
            setActive((current) => current ?? last);
          }
        }}
        onBlur={() => setActive(null)}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setActive(null);
        }}
      >
        <div
          aria-hidden="true"
          className="relative grid border-b border-edge"
          style={grid}
        >
          {columns.map((column, i) => (
            <div
              key={column.key}
              className={cx(
                PLOT,
                "flex flex-col items-center justify-end rounded-t-md pt-1",
                active === i && "bg-linen",
              )}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setActive(i);
              }}
              onPointerDown={(event) => {
                // A finger has no hover, so a tap picks the bar and a second tap lets go.
                if (event.pointerType !== "mouse") {
                  setActive((current) => (current === i ? null : i));
                }
              }}
            >
              {column.value > 0 && (
                <>
                  <span className="mb-1.5 text-[0.75rem] leading-none font-semibold whitespace-nowrap tabular-nums">
                    {column.label}
                  </span>
                  <span
                    className={cx(
                      "w-[56%] max-w-11 shrink-0 rounded-t",
                      column.partial ? "bg-rose" : "bg-claret",
                    )}
                    style={{
                      height: `max(2px, calc(var(--bar) * ${column.value / max}))`,
                    }}
                  />
                </>
              )}
            </div>
          ))}
          {max === 0 && (
            <p className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-label text-ash">
              Nothing in this period yet.
            </p>
          )}
        </div>
        <div
          aria-hidden="true"
          className="mt-2 grid text-center text-[0.75rem] leading-none whitespace-nowrap text-mist tabular-nums"
          style={grid}
        >
          {columns.map((column) => (
            <span key={column.key}>{column.tick}</span>
          ))}
        </div>
      </div>

      {footnote && <p className="mt-4 text-label text-ash">{footnote}</p>}

      {/* `sr-only` on a wrapper: a table ignores the 1px box and widens the page. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">{title}</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => (
              <tr key={column.key}>
                <th scope="row">{periodOf(column)}</th>
                <td>{column.exact ?? column.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
