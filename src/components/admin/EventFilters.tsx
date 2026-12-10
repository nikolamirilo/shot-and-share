import Link from "next/link";
import { MdSearch } from "react-icons/md";

import { PLAN_FILTERS, eventsHref } from "@/components/admin/plans";
import { SEGMENTED, segmentLinkClass } from "@/components/admin/segmented";
import { Button, inputClass } from "@/components/ui";
import { tablistClass } from "@/components/ui/tabs/styles";
import type { PlanFilter } from "@/lib/admin/stats";
import { cx } from "@/utils/cx";

export function EventFilters({
  plan,
  search,
}: {
  plan: PlanFilter;
  search: string;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <nav
        aria-label="Filter by plan"
        className={tablistClass(SEGMENTED, "sm:max-w-xs")}
      >
        {PLAN_FILTERS.map((filter) => {
          const selected = filter.key === plan;
          return (
            <Link
              key={filter.key}
              href={eventsHref({ plan: filter.key, search, page: 1 })}
              aria-current={selected ? "page" : undefined}
              className={segmentLinkClass(selected)}
            >
              {filter.label}
            </Link>
          );
        })}
      </nav>

      <form method="get" role="search" className="flex gap-2">
        {plan !== "all" && <input type="hidden" name="plan" value={plan} />}
        <label htmlFor="q" className="sr-only">
          Search events by name
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={search}
          maxLength={100}
          placeholder="Search by event name"
          className={cx(inputClass, "min-w-0 sm:w-72")}
        />
        <Button type="submit" variant="secondary" aria-label="Search">
          <MdSearch aria-hidden className="shrink-0 text-[1.25em]" />
        </Button>
      </form>
    </div>
  );
}
