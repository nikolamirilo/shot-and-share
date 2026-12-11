import type { MonthRow } from "@/lib/admin/stats";
import { cx } from "@/utils/cx";
import { formatCount, formatMoney } from "@/utils/format";

const HEAD = "px-1.5 pb-2.5 font-normal first:pl-0 last:pr-0 sm:px-2";
const CELL = "px-1.5 py-2.5 text-right tabular-nums last:pr-0 sm:px-2";

function Count({ value }: { value: number }) {
  return (
    <td className={cx(CELL, value === 0 && "text-mist")}>{formatCount(value)}</td>
  );
}

/** `months` newest first. The first one is in progress. */
export function MonthlyTable({ months }: { months: MonthRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[17rem] text-small">
        <thead>
          {/* Tighter on phones, so four columns fit without scrolling. */}
          <tr className="font-mono text-[0.625rem] tracking-[0.1em] text-mist uppercase sm:text-micro sm:tracking-[0.16em]">
            <th scope="col" className={`${HEAD} text-left`}>
              Month
            </th>
            <th scope="col" className={`${HEAD} text-right`}>
              Sign-ups
            </th>
            <th scope="col" className={`${HEAD} text-right`}>
              Upgrades
            </th>
            <th scope="col" className={`${HEAD} text-right`}>
              Revenue
            </th>
          </tr>
        </thead>
        <tbody>
          {months.map((month, i) => (
            <tr key={month.key} className="border-t border-edge">
              <th
                scope="row"
                className="py-2.5 pr-1.5 text-left font-semibold whitespace-nowrap sm:pr-2"
              >
                {month.label}
                {i === 0 && (
                  <span className="block text-label font-normal text-mist sm:ml-2 sm:inline">
                    so far
                  </span>
                )}
              </th>
              <Count value={month.users} />
              <Count value={month.upgrades} />
              <td className={cx(CELL, !month.revenue?.cents && "text-mist")}>
                {month.revenue?.cents
                  ? formatMoney(month.revenue.cents, month.revenue.currency)
                  : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
