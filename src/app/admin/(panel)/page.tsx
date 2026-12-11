import type { Metadata } from "next";
import type { ReactNode } from "react";

import {
  monthColumns,
  revenueColumns,
  sumOf,
  weekColumns,
} from "@/components/admin/chart-columns";
import { ColumnChart } from "@/components/admin/ColumnChart";
import { MonthlyTable } from "@/components/admin/MonthlyTable";
import { PlanSplit, StorageByPlan } from "@/components/admin/PlanSplit";
import { StatTile } from "@/components/admin/StatTile";
import { Card } from "@/components/ui";
import {
  MONTHS_SHOWN,
  NEAR_FULL,
  WEEKS_SHOWN,
  loadAdminStats,
  type Revenue,
} from "@/lib/admin/stats";
import { requireAdmin } from "@/lib/guards/admin";
import {
  formatAverage,
  formatBytes,
  formatCompactCount,
  formatCount,
  formatMoney,
  formatShare,
} from "@/utils/format";

export const metadata: Metadata = { title: "Admin overview" };
export const dynamic = "force-dynamic";

function shareOf(part: number, whole: number): string {
  const percent = whole > 0 ? Math.round((part / whole) * 100) : 0;
  return `${percent}% of all events`;
}

function revenueProblem(revenue: Revenue): string | undefined {
  if (revenue.state === "unset") return "Creem is not set up here";
  if (revenue.state === "failed") return "Creem did not answer";
  return undefined;
}

function nearFullNote(count: number): string {
  const limit = `${NEAR_FULL * 100}%`;
  if (count === 0) return `No event has passed ${limit} of its storage.`;
  if (count === 1) return `1 event has passed ${limit} of its storage.`;
  return `${formatCount(count)} events have passed ${limit} of their storage.`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-mono text-micro uppercase tracking-[0.16em] text-mist">
        {title}
      </h2>
      <div className="mt-3 space-y-3 sm:space-y-4">{children}</div>
    </section>
  );
}

function Tiles({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{children}</dl>
  );
}

function ChartCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0">
      <h3 className="text-h3">{title}</h3>
      <p className="mt-1 text-small text-ash">{hint}</p>
      {children}
    </Card>
  );
}

function ChartRow({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 grid gap-8 md:grid-cols-3 md:gap-6 lg:gap-10">
      {children}
    </div>
  );
}

export default async function AdminOverviewPage() {
  await requireAdmin();

  const { users, events, media, perEvent, storage, sales, months, weeks } =
    await loadAdminStats();
  const paidEvents = events.total - events.plans.free;
  const { revenue } = sales;
  const acrossEvents = `Average across ${formatCount(events.total)} ${events.total === 1 ? "event" : "events"}`;

  const weekly = [
    { title: "Sign-ups", columns: weekColumns(weeks, (week) => week.users) },
    { title: "New events", columns: weekColumns(weeks, (week) => week.events) },
    {
      title: "Guest uploads",
      columns: weekColumns(weeks, (week) => week.uploads),
    },
  ];
  const monthly = [
    { title: "Sign-ups", columns: monthColumns(months, (month) => month.users) },
    {
      title: "Plan upgrades",
      columns: monthColumns(months, (month) => month.upgrades),
    },
  ];
  const monthlyRevenue = revenueColumns(months);

  return (
    <div className="mx-auto max-w-6xl space-y-9 px-4 py-8 sm:px-5 sm:py-10">
      <header>
        <h1 className="text-[2.25rem] sm:text-h1">Overview</h1>
        <p className="mt-2 text-small text-ash">
          Every account, counted live each time this page loads.
        </p>
      </header>

      <Section title="Users and events">
        <Tiles>
          <StatTile
            label="Users"
            value={formatCompactCount(users.total)}
            hint={`+${formatCount(users.last30)} in the last 30 days`}
          />
          <StatTile
            label="New users this week"
            value={formatCompactCount(users.last7)}
            hint="Sign-ups in the last 7 days"
          />
          <StatTile
            label="Events"
            value={formatCompactCount(events.total)}
            hint={`+${formatCount(events.last30)} in the last 30 days`}
          />
          <StatTile
            label="Active events"
            value={formatCompactCount(events.active)}
            hint={`${formatCount(events.expired)} expired`}
          />
        </Tiles>

        <ChartCard
          title={`Last ${WEEKS_SHOWN} weeks`}
          hint="Per week, Monday to Sunday (UTC). A lighter bar is the week in progress."
        >
          <ChartRow>
            {weekly.map(({ title, columns }) => (
              <ColumnChart
                key={title}
                title={title}
                total={formatCompactCount(sumOf(columns))}
                columns={columns}
              />
            ))}
          </ChartRow>
        </ChartCard>
      </Section>

      <Section title="Plans and sales">
        <Tiles>
          <StatTile
            label="Free events"
            value={formatCompactCount(events.plans.free)}
            hint={shareOf(events.plans.free, events.total)}
          />
          <StatTile
            label="Paid events"
            value={formatCompactCount(paidEvents)}
            hint={shareOf(paidEvents, events.total)}
          />
          <StatTile
            label={revenue.state === "ok" && revenue.testMode ? "Revenue (test mode)" : "Revenue"}
            value={
              revenue.state === "ok"
                ? formatMoney(revenue.gross.cents, revenue.gross.currency)
                : "–"
            }
            hint={
              revenue.state === "ok"
                ? `${formatMoney(revenue.net.cents, revenue.net.currency)} after fees and tax`
                : revenueProblem(revenue)
            }
          />
          <StatTile
            label="Refunds"
            value={formatCompactCount(sales.refunds)}
            hint={
              revenue.state === "ok"
                ? `Of ${formatCount(revenue.payments)} ${revenue.payments === 1 ? "payment" : "payments"}`
                : "Payments given back"
            }
          />
        </Tiles>

        <ChartCard
          title={`Last ${MONTHS_SHOWN} months`}
          hint="Per month (UTC). A lighter bar is the month in progress."
        >
          <ChartRow>
            {monthly.map(({ title, columns }) => (
              <ColumnChart
                key={title}
                title={title}
                total={formatCompactCount(sumOf(columns))}
                columns={columns}
              />
            ))}
            <ColumnChart
              title="Revenue"
              total={
                monthlyRevenue && revenue.state === "ok"
                  ? formatMoney(sumOf(monthlyRevenue), revenue.gross.currency)
                  : "–"
              }
              columns={monthlyRevenue ?? []}
              note={monthlyRevenue ? undefined : revenueProblem(revenue)}
            />
          </ChartRow>

          <div className="mt-8 border-t border-edge pt-5">
            <MonthlyTable months={months} />
            <p className="mt-3 text-[0.8125rem] text-ash">
              Events counts only events that still exist, so older months can
              look smaller than they were.
            </p>
          </div>
        </ChartCard>
      </Section>

      <Section title="Guest activity">
        <Tiles>
          <StatTile
            label="Photos"
            value={formatCompactCount(media.photos)}
            hint="Uploaded by guests"
          />
          <StatTile
            label="Videos"
            value={formatCompactCount(media.videos)}
            hint="Uploaded by guests"
          />
          <StatTile
            label="Storage used"
            value={formatBytes(media.storageBytes)}
            hint="Across all events"
          />
          <StatTile
            label="Link opens"
            value={formatCompactCount(media.linkOpens)}
            hint="Guest devices that opened a link"
          />
        </Tiles>
      </Section>

      <Section title="Per event">
        <Tiles>
          <StatTile
            label="Photos per event"
            value={perEvent ? formatAverage(perEvent.photos) : "–"}
            hint={perEvent ? acrossEvents : "No events yet"}
          />
          <StatTile
            label="Videos per event"
            value={perEvent ? formatAverage(perEvent.videos) : "–"}
            hint={perEvent ? acrossEvents : "No events yet"}
          />
          <StatTile
            label="Storage used per event"
            value={storage.share === null ? "–" : formatShare(storage.share)}
            hint={
              storage.share === null
                ? "No events yet"
                : "Average share of the plan's storage"
            }
          />
          <StatTile
            label="Link opens per event"
            value={perEvent ? formatAverage(perEvent.linkOpens) : "–"}
            hint={perEvent ? "Guest devices, on average" : "No events yet"}
          />
        </Tiles>
      </Section>

      <Section title="By plan">
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
          <ChartCard
            title="Events by plan"
            hint={`Share of all ${formatCount(events.total)} events.`}
          >
            <div className="mt-5">
              <PlanSplit plans={events.plans} />
            </div>
          </ChartCard>

          <ChartCard
            title="Storage used by plan"
            hint="How much of its storage an event has filled, on average."
          >
            <div className="mt-5">
              <StorageByPlan byPlan={storage.byPlan} />
            </div>
            <p className="mt-5 text-[0.8125rem] text-ash">
              {nearFullNote(storage.nearFull)}
            </p>
          </ChartCard>
        </div>
      </Section>
    </div>
  );
}
