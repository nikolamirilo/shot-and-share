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

const BAR_PX = 88;
/** Room above the tallest bar for its value. */
const LABEL_PX = 24;
/** The baseline and the row of ticks under it. */
const TICKS_PX = 19;

function periodOf(column: ChartColumn): string {
  return column.partial ? `${column.period}, so far` : column.period;
}

function Heading({
  title,
  value,
  caption,
}: {
  title: string;
  value: string;
  caption?: string;
}) {
  return (
    <>
      <figcaption className="text-label font-semibold text-ash">{title}</figcaption>
      <p
        className="mt-2 flex items-baseline gap-2"
        aria-live="polite"
        aria-atomic="true"
      >
        <span
          className="font-display text-[1.625rem] font-extrabold leading-none tracking-[-0.03em]"
          style={{ fontStretch: "86%" }}
        >
          {value}
        </span>
        {caption && (
          <span className="truncate text-[0.8125rem] text-ash">{caption}</span>
        )}
      </p>
    </>
  );
}

/**
 * The figure above the bars is the total until a bar is pointed at, tapped or reached
 * with the arrow keys, and that bar's own figure while it is.
 */
export function ColumnChart({
  title,
  total,
  columns,
  note,
}: {
  title: string;
  /** Every column added up: "12", "€1.68". */
  total: string;
  columns: ChartColumn[];
  /** Shown in place of the bars when there is nothing to draw. */
  note?: string;
}) {
  const [active, setActive] = useState<number | null>(null);

  if (note) {
    return (
      <figure className="min-w-0">
        <Heading title={title} value="–" />
        <p
          className="mt-3 flex items-center justify-center rounded-lg bg-linen px-3 text-center text-[0.8125rem] text-ash"
          style={{ height: BAR_PX + LABEL_PX + TICKS_PX }}
        >
          {note}
        </p>
      </figure>
    );
  }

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

  return (
    <figure className="min-w-0">
      <Heading
        title={title}
        value={shown ? (shown.exact ?? shown.label) : total}
        caption={shown ? periodOf(shown) : "in total"}
      />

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
        <div aria-hidden="true" className="grid border-b border-edge" style={grid}>
          {columns.map((column, i) => (
            <div
              key={column.key}
              className={cx(
                "flex flex-col items-center justify-end rounded-t-md px-1 pt-1",
                active === i && "bg-linen",
              )}
              style={{ height: BAR_PX + LABEL_PX }}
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
                  <span className="mb-1 text-[0.75rem] font-semibold leading-none tabular-nums whitespace-nowrap">
                    {column.label}
                  </span>
                  <span
                    className={cx(
                      "w-full max-w-6 shrink-0 rounded-t",
                      column.partial ? "bg-rose" : "bg-claret",
                    )}
                    style={{
                      height: Math.max(
                        2,
                        Math.round((column.value / max) * BAR_PX),
                      ),
                    }}
                  />
                </>
              )}
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="mt-1.5 grid text-center text-[0.75rem] leading-none whitespace-nowrap text-mist tabular-nums"
          style={grid}
        >
          {columns.map((column) => (
            <span key={column.key}>{column.tick}</span>
          ))}
        </div>
      </div>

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
