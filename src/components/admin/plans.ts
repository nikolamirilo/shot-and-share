import type { PlanBucket, PlanFilter } from "@/lib/admin/stats";

export const PLAN_ORDER: PlanBucket[] = ["free", "plus", "pro", "other"];

export const PLAN_LABELS: Record<PlanBucket, string> = {
  free: "Free",
  plus: "Plus",
  pro: "Pro",
  other: "Older paid plan",
};

export const PLAN_FILTERS: { key: PlanFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "free", label: "Free" },
  { key: "paid", label: "Paid" },
];

export function eventsHref({
  plan,
  search,
  page,
}: {
  plan: PlanFilter;
  search: string;
  page: number;
}): string {
  const params = new URLSearchParams();
  if (plan !== "all") params.set("plan", plan);
  if (search) params.set("q", search);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/events?${query}` : "/admin/events";
}
