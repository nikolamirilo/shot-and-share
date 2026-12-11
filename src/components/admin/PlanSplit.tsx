import { PLAN_LABELS, PLAN_ORDER } from "@/components/admin/plans";
import type { PlanBucket } from "@/lib/admin/stats";
import { formatCount } from "@/utils/format";

function eventsLabel(n: number): string {
  return `${formatCount(n)} ${n === 1 ? "event" : "events"}`;
}

export function PlanSplit({ plans }: { plans: Record<PlanBucket, number> }) {
  const total = PLAN_ORDER.reduce((sum, key) => sum + plans[key], 0);
  const rows = PLAN_ORDER.filter((key) => key !== "other" || plans.other > 0);

  return (
    <ul className="space-y-4">
      {rows.map((key) => {
        const count = plans[key];
        const share = total > 0 ? count / total : 0;
        const percent = Math.round(share * 100);
        return (
          <li
            key={key}
            className="grid grid-cols-[minmax(0,7.5rem)_1fr_3rem] items-center gap-3 sm:gap-4"
          >
            <div className="min-w-0">
              <p className="text-small font-semibold">{PLAN_LABELS[key]}</p>
              <p className="text-[0.8125rem] text-ash">{eventsLabel(count)}</p>
            </div>
            <div
              role="img"
              aria-label={`${PLAN_LABELS[key]}: ${eventsLabel(count)}, ${percent}% of all events`}
              className="h-2 overflow-hidden rounded-full bg-rose-soft/60"
            >
              <div
                className="h-full rounded-full bg-claret"
                style={{ width: `${share * 100}%` }}
              />
            </div>
            <p className="text-right text-small font-semibold tabular-nums">
              {percent}%
            </p>
          </li>
        );
      })}
    </ul>
  );
}
