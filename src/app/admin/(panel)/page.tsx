import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  MdArrowForward,
  MdOutlineCalendarMonth,
  MdOutlineGroup,
  MdOutlinePayments,
  MdOutlineWorkspacePremium,
} from "react-icons/md";

import {
  countSeries,
  monthColumns,
  revenueSeries,
  weekColumns,
} from "@/components/admin/chart-columns";
import { MonthlyTable } from "@/components/admin/MonthlyTable";
import { PlanSplit, StorageByPlan } from "@/components/admin/PlanSplit";
import { StatTile } from "@/components/admin/StatTile";
import { Trends, type TrendGroup } from "@/components/admin/Trends";
import { Card, Stat } from "@/components/ui";
import {
  MONTHS_SHOWN,
  NEAR_FULL,
  WEEKS_SHOWN,
  loadAdminStats,
  type Revenue,
} from "@/lib/admin/stats";
import { requireAdmin } from "@/lib/guards/admin";
import { cx } from "@/utils/cx";
import {
  formatAverage,
  formatBytes,
  formatCompactCount,
  formatCount,
  formatMoney,
  formatShare,
  pluralise,
} from "@/utils/format";

export const metadata: Metadata = { title: "Admin overview" };
export const dynamic = "force-dynamic";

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

function Growth({ count }: { count: number }) {
  if (count === 0) return <>None in the last 30 days</>;
  return (
    <>
      <span className="font-semibold text-pine">+{formatCount(count)}</span> in
      the last 30 days
    </>
  );
}

function Panel({
  title,
  hint,
  action,
  className,
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card as="section" className={cx("min-w-0", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">{title}</h2>
        {action}
      </div>
      {hint && <p className="mt-2 text-label text-ash">{hint}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  );
}

export default async function AdminOverviewPage() {
  await requireAdmin();

  const { users, events, media, perEvent, storage, sales, months, weeks } =
    await loadAdminStats();
  const paidEvents = events.total - events.plans.free;
  const paidShare = events.total > 0 ? paidEvents / events.total : 0;
  const { revenue } = sales;
  const perEventHint = (average: number | undefined) =>
    average === undefined ? "No events yet" : `${formatAverage(average)} per event`;

  const trends: TrendGroup[] = [
    {
      key: "months",
      label: `Last ${MONTHS_SHOWN} months`,
      footnote: "The lighter bar is the month in progress.",
      series: [
        countSeries(
          { key: "signups", label: "Sign-ups", title: "Sign-ups per month" },
          monthColumns(months, (month) => month.users),
        ),
        countSeries(
          { key: "upgrades", label: "Upgrades", title: "Plan upgrades per month" },
          monthColumns(months, (month) => month.upgrades),
        ),
        revenueSeries(
          { key: "revenue", label: "Revenue", title: "Revenue per month" },
          months,
          revenueProblem(revenue),
        ),
      ],
    },
    {
      key: "weeks",
      label: `Last ${WEEKS_SHOWN} weeks`,
      footnote:
        "Weeks run Monday to Sunday (UTC). The lighter bar is the week in progress.",
      series: [
        countSeries(
          { key: "events", label: "New events", title: "New events per week" },
          weekColumns(weeks, (week) => week.events),
        ),
        countSeries(
          { key: "uploads", label: "Uploads", title: "Guest uploads per week" },
          weekColumns(weeks, (week) => week.uploads),
        ),
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-5 sm:py-9">
      <header>
        <h1 className="text-h2 sm:text-[2.25rem]">Overview</h1>
        <p className="mt-1.5 text-small text-ash">
          Counted live each time this page loads.
        </p>
      </header>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="Users"
          icon={MdOutlineGroup}
          value={formatCompactCount(users.total)}
          hint={<Growth count={users.last30} />}
        />
        <StatTile
          label="Events"
          icon={MdOutlineCalendarMonth}
          value={formatCompactCount(events.total)}
          hint={<Growth count={events.last30} />}
        />
        <StatTile
          label="Paid events"
          icon={MdOutlineWorkspacePremium}
          value={formatCompactCount(paidEvents)}
          hint={`${Math.round(paidShare * 100)}% of all events`}
        />
        <StatTile
          label={
            revenue.state === "ok" && revenue.testMode
              ? "Revenue (test mode)"
              : "Revenue"
          }
          icon={MdOutlinePayments}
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
      </dl>

      {/* Below `lg` the two columns dissolve and `order` sets one sequence. */}
      <div className="mt-3 grid gap-3 sm:mt-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        <div className="contents lg:col-span-2 lg:flex lg:flex-col lg:gap-4">
          <Panel
            title="Trends"
            hint="Pick a number to see it over time."
            className="order-1 sm:col-span-2"
          >
            <Trends groups={trends} />
          </Panel>

          <Panel title="Month by month" className="order-5 sm:col-span-2 lg:flex-1">
            <MonthlyTable months={months} />
            <p className="mt-4 text-label text-ash">
              {revenue.state === "ok"
                ? `All time: ${pluralise(revenue.payments, "payment")}, ${pluralise(sales.refunds, "refund")}.`
                : `All time: ${pluralise(sales.refunds, "refund")}.`}
            </p>
          </Panel>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <Panel title="Guest activity" className="order-2 sm:col-span-2">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 lg:grid-cols-2">
              <Stat
                label="Photos"
                value={formatCompactCount(media.photos)}
                hint={perEventHint(perEvent?.photos)}
              />
              <Stat
                label="Videos"
                value={formatCompactCount(media.videos)}
                hint={perEventHint(perEvent?.videos)}
              />
              <Stat
                label="Link opens"
                value={formatCompactCount(media.linkOpens)}
                hint={perEventHint(perEvent?.linkOpens)}
              />
              <Stat
                label="Storage"
                value={formatBytes(media.storageBytes)}
                hint={
                  storage.share === null
                    ? "No events yet"
                    : `${formatShare(storage.share)} of plan storage`
                }
              />
            </dl>
          </Panel>

          <Panel
            title="Events by plan"
            hint={`${formatCount(events.active)} active, ${formatCount(events.expired)} expired.`}
            action={
              <Link
                href="/admin/events"
                className="group inline-flex items-center gap-1 text-label font-semibold underline decoration-claret decoration-2 underline-offset-4 hover:decoration-ink"
              >
                All events
                <MdArrowForward
                  aria-hidden
                  className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </Link>
            }
            className="order-3"
          >
            <PlanSplit plans={events.plans} />
          </Panel>

          <Panel
            title="Storage used by plan"
            hint="How much of its storage an event has filled, on average."
            className="order-4 lg:flex-1"
          >
            <StorageByPlan byPlan={storage.byPlan} />
            <p className="mt-5 text-label text-ash">
              {nearFullNote(storage.nearFull)}
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
