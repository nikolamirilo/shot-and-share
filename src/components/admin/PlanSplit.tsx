import { MeterList } from "@/components/admin/MeterList";
import { PLAN_LABELS, PLAN_ORDER } from "@/components/admin/plans";
import type { PlanBucket, StorageUse } from "@/lib/admin/stats";
import { formatBytes, formatCount, formatShare } from "@/utils/format";

function eventsLabel(n: number): string {
  return `${formatCount(n)} ${n === 1 ? "event" : "events"}`;
}

function shownPlans(has: (key: PlanBucket) => boolean): PlanBucket[] {
  return PLAN_ORDER.filter((key) => key !== "other" || has(key));
}

export function PlanSplit({ plans }: { plans: Record<PlanBucket, number> }) {
  const total = PLAN_ORDER.reduce((sum, key) => sum + plans[key], 0);

  return (
    <MeterList
      rows={shownPlans((key) => plans[key] > 0).map((key) => {
        const count = plans[key];
        const share = total > 0 ? count / total : 0;
        const percent = `${Math.round(share * 100)}%`;
        return {
          key,
          label: PLAN_LABELS[key],
          detail: eventsLabel(count),
          share,
          figure: percent,
          description: `${PLAN_LABELS[key]}: ${eventsLabel(count)}, ${percent} of all events`,
        };
      })}
    />
  );
}

export function StorageByPlan({ byPlan }: { byPlan: StorageUse["byPlan"] }) {
  return (
    <MeterList
      rows={shownPlans((key) => byPlan[key].events > 0).map((key) => {
        const { events, usedBytes, share } = byPlan[key];
        const figure = share === null ? "–" : formatShare(share);
        const detail =
          events > 0 ? `${formatBytes(usedBytes / events)} per event` : "No events";
        return {
          key,
          label: PLAN_LABELS[key],
          detail,
          share: share ?? 0,
          figure,
          description:
            share === null
              ? `${PLAN_LABELS[key]}: no events`
              : `${PLAN_LABELS[key]}: ${figure} of its storage used on average, ${detail}`,
        };
      })}
    />
  );
}
