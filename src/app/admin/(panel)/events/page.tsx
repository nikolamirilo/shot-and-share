import type { Metadata } from "next";

import { EventFilters } from "@/components/admin/EventFilters";
import { EventsTable } from "@/components/admin/EventsTable";
import { Pagination } from "@/components/admin/Pagination";
import { Card } from "@/components/ui";
import {
  EVENTS_PER_PAGE,
  listAdminEvents,
  type PlanFilter,
} from "@/lib/admin/stats";
import { requireAdmin } from "@/lib/guards/admin";
import { formatCount } from "@/utils/format";

export const metadata: Metadata = { title: "Admin events" };
export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parsePlan(value: string): PlanFilter {
  return value === "free" || value === "paid" ? value : "all";
}

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();

  const params = await searchParams;
  const plan = parsePlan(first(params.plan));
  const search = first(params.q).trim().slice(0, 100);
  const page = Number.parseInt(first(params.page), 10) || 1;

  const result = await listAdminEvents({ plan, search, page });
  const start = (result.page - 1) * EVENTS_PER_PAGE + 1;
  const end = start + result.rows.length - 1;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:space-y-6 sm:px-5 sm:py-9">
      <header>
        <h1 className="text-h2 sm:text-[2.25rem]">Events</h1>
        <p className="mt-1.5 text-small text-ash">
          {result.total === 0
            ? "No events match."
            : `Showing ${formatCount(start)}–${formatCount(end)} of ${formatCount(result.total)}, newest first. Open one to see the page its guests see.`}
        </p>
      </header>

      <EventFilters plan={plan} search={search} />

      {result.rows.length > 0 ? (
        <EventsTable rows={result.rows} />
      ) : (
        <Card>
          <p className="text-small text-ash">
            {search
              ? `No event names contain “${search}”.`
              : "No events here yet."}
          </p>
        </Card>
      )}

      <Pagination
        plan={plan}
        search={search}
        page={result.page}
        pages={result.pages}
      />
    </div>
  );
}
