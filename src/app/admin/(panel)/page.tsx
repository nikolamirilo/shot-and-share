import type { Metadata } from "next";
import type { ReactNode } from "react";

import { MonthlyTable } from "@/components/admin/MonthlyTable";
import { PlanSplit } from "@/components/admin/PlanSplit";
import { StatTile } from "@/components/admin/StatTile";
import { Card } from "@/components/ui";
import { MONTHS_SHOWN, loadAdminStats, type Revenue } from "@/lib/admin/stats";
import { requireAdmin } from "@/lib/guards/admin";
import {
  formatBytes,
  formatCompactCount,
  formatCount,
  formatMoney,
} from "@/utils/format";

export const metadata: Metadata = { title: "Admin overview" };
export const dynamic = "force-dynamic";

function shareOf(part: number, whole: number): string {
  const percent = whole > 0 ? Math.round((part / whole) * 100) : 0;
  return `${percent}% of all events`;
}

function revenueHint(revenue: Revenue): string {
  if (revenue.state === "unset") return "Creem is not set up here";
  if (revenue.state === "failed") return "Creem did not answer";
  return `${formatMoney(revenue.net.cents, revenue.net.currency)} after fees and tax`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-mono text-micro uppercase tracking-[0.16em] text-mist">
        {title}
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {children}
      </dl>
    </section>
  );
}

export default async function AdminOverviewPage() {
  await requireAdmin();

  const { users, events, media, sales, months } = await loadAdminStats();
  const paidEvents = events.total - events.plans.free;
  const { revenue } = sales;

  return (
    <div className="mx-auto max-w-6xl space-y-9 px-4 py-8 sm:px-5 sm:py-10">
      <header>
        <h1 className="text-[2.25rem] sm:text-h1">Overview</h1>
        <p className="mt-2 text-small text-ash">
          Every account, counted live each time this page loads.
        </p>
      </header>

      <Section title="Users and events">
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
      </Section>

      <Section title="Plans and sales">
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
          hint={revenueHint(revenue)}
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
      </Section>

      <Section title="Guest activity">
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
      </Section>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <Card className="min-w-0">
          <h2 className="text-h3">Events by plan</h2>
          <p className="mt-1 text-small text-ash">
            Share of all {formatCount(events.total)} events.
          </p>
          <div className="mt-5">
            <PlanSplit plans={events.plans} />
          </div>
        </Card>

        <Card className="min-w-0">
          <h2 className="text-h3">Last {MONTHS_SHOWN} months</h2>
          <p className="mt-1 text-small text-ash">
            Sign-ups, events, plan upgrades and Creem revenue per month (UTC).
          </p>
          <div className="mt-4">
            <MonthlyTable months={months} />
          </div>
        </Card>
      </div>
    </div>
  );
}
