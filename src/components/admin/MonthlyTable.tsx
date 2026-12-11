import type { MonthRow } from "@/lib/admin/stats";
import { formatCount, formatMoney } from "@/utils/format";

const HEAD = "px-2 pb-2 font-normal first:pl-0 last:pr-0";
const CELL = "px-2 py-2.5 text-right tabular-nums last:pr-0";

export function MonthlyTable({ months }: { months: MonthRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[26rem] text-small">
        <thead>
          <tr className="font-mono text-micro uppercase tracking-[0.16em] text-mist">
            <th scope="col" className={`${HEAD} text-left`}>
              Month
            </th>
            <th scope="col" className={`${HEAD} text-right`}>
              Sign-ups
            </th>
            <th scope="col" className={`${HEAD} text-right`}>
              Events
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
          {months.map((month) => (
            <tr key={month.key} className="border-t border-edge">
              <th
                scope="row"
                className="py-2.5 pr-2 text-left font-semibold whitespace-nowrap"
              >
                {month.label}
              </th>
              <td className={CELL}>{formatCount(month.users)}</td>
              <td className={CELL}>{formatCount(month.events)}</td>
              <td className={CELL}>{formatCount(month.upgrades)}</td>
              <td className={CELL}>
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
