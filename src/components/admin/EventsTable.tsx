import { MdOpenInNew } from "react-icons/md";

import { PLAN_LABELS } from "@/components/admin/plans";
import { Badge } from "@/components/ui";
import type { AdminEventRow } from "@/lib/admin/stats";
import { describeRetention, formatCount } from "@/utils/format";

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const HEAD = "px-4 py-3 font-normal";
const CELL = "px-4 py-3";
const SUB = "mt-0.5 text-[0.8125rem] text-ash";

function statusLines(row: AdminEventRow): [string, string | null] {
  if (row.status === "active") return ["Active", describeRetention(row.expiresAt)];
  if (row.status === "expired") {
    return [
      "Expired",
      row.expiresAt ? `Ended ${DATE.format(new Date(row.expiresAt))}` : null,
    ];
  }
  return ["Deleted", null];
}

export function EventsTable({ rows }: { rows: AdminEventRow[] }) {
  return (
    <div className="card overflow-hidden">
      {/* `relative` keeps the sr-only labels inside the scroll box. */}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[60rem] text-small">
          <thead className="bg-blush/60">
            <tr className="font-mono text-micro uppercase tracking-[0.16em] text-mist">
              <th scope="col" className={`${HEAD} text-left`}>Event</th>
              <th scope="col" className={`${HEAD} text-left`}>Host</th>
              <th scope="col" className={`${HEAD} text-left`}>Plan</th>
              <th scope="col" className={`${HEAD} text-left`}>Status</th>
              <th scope="col" className={`${HEAD} text-right`}>Photos</th>
              <th scope="col" className={`${HEAD} text-right`}>Link opens</th>
              <th scope="col" className={`${HEAD} text-right`}>
                <span className="sr-only">Guest page</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const [status, statusNote] = statusLines(row);
              return (
                <tr key={row.id} className="border-t border-edge align-top">
                  <th scope="row" className={`${CELL} text-left font-normal`}>
                    <p className="font-semibold">{row.name}</p>
                    <p className={SUB}>
                      Created {DATE.format(new Date(row.createdAt))}
                    </p>
                  </th>
                  <td className={CELL}>
                    <p className="break-all">{row.host?.email ?? "Unknown host"}</p>
                    {row.host?.name && <p className={SUB}>{row.host.name}</p>}
                  </td>
                  <td className={CELL}>
                    <Badge tone={row.plan === "free" ? "outline" : "brand"}>
                      {PLAN_LABELS[row.plan]}
                    </Badge>
                  </td>
                  <td className={CELL}>
                    <p className="font-semibold">{status}</p>
                    {statusNote && <p className={SUB}>{statusNote}</p>}
                  </td>
                  <td className={`${CELL} text-right tabular-nums`}>
                    {formatCount(row.photos)}
                  </td>
                  <td className={`${CELL} text-right tabular-nums`}>
                    {formatCount(row.linkOpens)}
                  </td>
                  <td className={`${CELL} text-right whitespace-nowrap`}>
                    {row.link ? (
                      <a
                        href={row.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold underline decoration-claret decoration-2 underline-offset-4 hover:decoration-ink"
                      >
                        Open event
                        <MdOpenInNew aria-hidden className="shrink-0" />
                        <span className="sr-only">{`: ${row.name}, in a new tab`}</span>
                      </a>
                    ) : (
                      <span className="text-mist">No active link</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
