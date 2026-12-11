import Link from "next/link";
import { MdSearch } from "react-icons/md";

import { PLAN_FILTERS, eventsHref } from "@/components/admin/plans";
import { Button, inputClass } from "@/components/ui";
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
    <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-3.5">
      <nav aria-label="Filter by plan" className="flex gap-1">
        {PLAN_FILTERS.map((filter) => {
          const selected = filter.key === plan;
          return (
            <Link
              key={filter.key}
              href={eventsHref({ plan: filter.key, search, page: 1 })}
              aria-current={selected ? "page" : undefined}
              className={cx(
                "inline-flex min-h-11 flex-1 touch-manipulation items-center justify-center rounded-control px-4 text-small font-semibold whitespace-nowrap transition-colors duration-150 sm:flex-none",
                selected
                  ? "bg-blush text-ink"
                  : "text-ash hover:bg-linen hover:text-ink",
              )}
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
