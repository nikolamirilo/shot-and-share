import type { ChartColumn } from "@/components/admin/ColumnChart";
import type { TrendSeries } from "@/components/admin/Trends";
import type { MonthRow, WeekRow } from "@/lib/admin/stats";
import {
  formatCompactCount,
  formatCount,
  formatMoney,
  formatMoneyShort,
} from "@/utils/format";

const DAY_MS = 86_400_000;

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function counted(value: number) {
  return {
    value,
    label: formatCompactCount(value),
    exact: formatCount(value),
  };
}

/** `weeks` oldest first. The last one is the week in progress. */
export function weekColumns(
  weeks: WeekRow[],
  pick: (week: WeekRow) => number,
): ChartColumn[] {
  let shownMonth = "";

  return weeks.map((week, i) => {
    const start = new Date(`${week.key}T00:00:00Z`);
    const end = new Date(start.getTime() + 6 * DAY_MS);
    const month = MONTH.format(start);
    const endMonth = MONTH.format(end);
    // The month is named once, where it starts.
    const tick =
      month === shownMonth ? DAY.format(start) : `${DAY.format(start)} ${month}`;
    shownMonth = month;

    return {
      key: week.key,
      tick,
      period:
        month === endMonth
          ? `${DAY.format(start)} to ${DAY.format(end)} ${month}`
          : `${DAY.format(start)} ${month} to ${DAY.format(end)} ${endMonth}`,
      ...counted(pick(week)),
      partial: i === weeks.length - 1,
    };
  });
}

function monthColumn(month: MonthRow, current: boolean) {
  const start = new Date(`${month.key}-01T00:00:00Z`);
  return {
    key: month.key,
    tick: MONTH.format(start),
    period: MONTH_LONG.format(start),
    partial: current,
  };
}

/** `months` newest first, as the table shows them. The first one is in progress. */
export function monthColumns(
  months: MonthRow[],
  pick: (month: MonthRow) => number,
): ChartColumn[] {
  return months
    .map((month, i) => ({
      ...monthColumn(month, i === 0),
      ...counted(pick(month)),
    }))
    .reverse();
}

/** Null when Creem could not be read. */
export function revenueColumns(months: MonthRow[]): ChartColumn[] | null {
  const columns: ChartColumn[] = [];
  for (const [i, month] of months.entries()) {
    if (!month.revenue) return null;
    const { cents, currency } = month.revenue;
    columns.push({
      ...monthColumn(month, i === 0),
      value: cents,
      label: formatMoneyShort(cents, currency),
      exact: formatMoney(cents, currency),
    });
  }
  return columns.reverse();
}

export function sumOf(columns: ChartColumn[]): number {
  return columns.reduce((sum, column) => sum + column.value, 0);
}

type SeriesName = Pick<TrendSeries, "key" | "label" | "title">;

export function countSeries(name: SeriesName, columns: ChartColumn[]): TrendSeries {
  const total = sumOf(columns);
  return {
    ...name,
    figure: formatCompactCount(total),
    total: formatCount(total),
    columns,
  };
}

/** `problem` says why Creem could not be read, and stands in for the bars. */
export function revenueSeries(
  name: SeriesName,
  months: MonthRow[],
  problem = "Revenue could not be read",
): TrendSeries {
  const columns = revenueColumns(months);
  const currency = months[0]?.revenue?.currency;
  if (!columns || !currency) {
    return { ...name, figure: "–", total: "–", columns: [], note: problem };
  }

  const cents = sumOf(columns);
  return {
    ...name,
    figure: formatMoneyShort(cents, currency),
    total: formatMoney(cents, currency),
    columns,
  };
}
