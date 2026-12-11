import { eventsHref } from "@/components/admin/plans";
import { Button, ButtonLink } from "@/components/ui";
import type { PlanFilter } from "@/lib/admin/stats";

export function Pagination({
  plan,
  search,
  page,
  pages,
}: {
  plan: PlanFilter;
  search: string;
  page: number;
  pages: number;
}) {
  if (pages <= 1) return null;

  const link = (to: number, label: string) =>
    to >= 1 && to <= pages ? (
      <ButtonLink
        href={eventsHref({ plan, search, page: to })}
        variant="secondary"
        size="sm"
      >
        {label}
      </ButtonLink>
    ) : (
      <Button variant="secondary" size="sm" disabled>
        {label}
      </Button>
    );

  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3">
      <p className="text-small text-ash">
        Page {page} of {pages}
      </p>
      <div className="flex gap-2">
        {link(page - 1, "Previous")}
        {link(page + 1, "Next")}
      </div>
    </nav>
  );
}
