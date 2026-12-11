import { MdOpenInNew } from "react-icons/md";

import { PLAN_LABELS } from "@/components/admin/plans";
import { Badge } from "@/components/ui";
import type { AdminEventRow } from "@/lib/admin/stats";
import { cx } from "@/utils/cx";
import { describeRetention, formatCount } from "@/utils/format";

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const HEAD = "px-4 py-3 font-normal";
const CELL = "px-4 py-3.5";
const SUB = "mt-0.5 text-label text-ash";
/** Long emails break where they must, not at every letter. */
const EMAIL = "[overflow-wrap:anywhere]";

function statusLines(row: AdminEventRow): [string, string | null] {
  if (row.status === "active")
    return ["Active", describeRetention(row.expiresAt)];
  if (row.status === "expired") {
    return [
      "Expired",
      row.expiresAt ? `Ended ${DATE.format(new Date(row.expiresAt))}` : null,
    ];
  }
  return ["Deleted", null];
}

function PlanBadge({ plan }: { plan: AdminEventRow["plan"] }) {
  return (
    <Badge tone={plan === "free" ? "outline" : "brand"}>
      {PLAN_LABELS[plan]}
    </Badge>
  );
}

function StatusDot({ status }: { status: AdminEventRow["status"] }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-block size-2 shrink-0 rounded-full",
        status === "active" ? "bg-pine" : "bg-mist/50",
      )}
    />
  );
}

function OpenLink({ row }: { row: AdminEventRow }) {
  if (!row.link)
    return <span className="text-label text-mist">No active link</span>;
  return (
    <a
      href={row.link}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-10 items-center gap-1.5 font-semibold underline decoration-claret decoration-2 underline-offset-4 hover:decoration-ink"
    >
      Open event
      <MdOpenInNew aria-hidden className="shrink-0" />
      <span className="sr-only">{`: ${row.name}, in a new tab`}</span>
    </a>
  );
}

/** Cards below `lg`, where the table's seven columns would scroll sideways. */
function EventCards({ rows }: { rows: AdminEventRow[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:hidden">
      {rows.map((row) => {
        const [status, statusNote] = statusLines(row);
        return (
          <li key={row.id} className="card flex min-w-0 flex-col p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-body font-semibold">{row.name}</p>
                <p className={SUB}>
                  Created {DATE.format(new Date(row.createdAt))}
                </p>
              </div>
              <PlanBadge plan={row.plan} />
            </div>

            <p className={cx("mt-3 text-small", EMAIL)}>
              {row.host?.email ?? "Unknown host"}
              {row.host?.name && (
                <span className="text-ash"> · {row.host.name}</span>
              )}
            </p>

            <p className="mt-2 flex items-center gap-2 text-small">
              <StatusDot status={row.status} />
              <span className="font-semibold">{status}</span>
              {statusNote && <span className="text-ash">{statusNote}</span>}
            </p>

            {/* `mt-auto` lines the footers up across a row of cards. */}
            <div className="mt-auto pt-4">
              <div className="flex items-end justify-between gap-3 border-t border-edge pt-3">
                <dl className="flex gap-5 text-small">
                  <div>
                    <dt className="eyebrow">Photos</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatCount(row.photos)}
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Link opens</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatCount(row.linkOpens)}
                    </dd>
                  </div>
                </dl>
                <OpenLink row={row} />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function EventsTable({ rows }: { rows: AdminEventRow[] }) {
  return (
    <>
      <EventCards rows={rows} />

      <div className="card hidden overflow-hidden lg:block">
        <table className="w-full text-small">
          <thead className="bg-blush/60">
            <tr className="font-mono text-micro tracking-[0.16em] text-mist uppercase">
              <th scope="col" className={`${HEAD} text-left`}>
                Event
              </th>
              <th scope="col" className={`${HEAD} text-left`}>
                Host
              </th>
              <th scope="col" className={`${HEAD} text-left`}>
                Plan
              </th>
              <th scope="col" className={`${HEAD} text-left`}>
                Status
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Photos
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                Link opens
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                <span className="sr-only">Guest page</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const [status, statusNote] = statusLines(row);
              return (
                <tr
                  key={row.id}
                  className="border-t border-edge align-top transition-colors hover:bg-linen/60"
                >
                  <th scope="row" className={`${CELL} text-left font-normal`}>
                    <p className="font-semibold">{row.name}</p>
                    <p className={SUB}>
                      Created {DATE.format(new Date(row.createdAt))}
                    </p>
                  </th>
                  <td className={cx(CELL, "max-w-64")}>
                    <p className={EMAIL}>{row.host?.email ?? "Unknown host"}</p>
                    {row.host?.name && <p className={SUB}>{row.host.name}</p>}
                  </td>
                  <td className={CELL}>
                    <PlanBadge plan={row.plan} />
                  </td>
                  <td className={CELL}>
                    <p className="flex items-center gap-2 font-semibold">
                      <StatusDot status={row.status} />
                      {status}
                    </p>
                    {statusNote && (
                      <p className={cx(SUB, "pl-4")}>{statusNote}</p>
                    )}
                  </td>
                  <td className={`${CELL} text-right tabular-nums`}>
                    {formatCount(row.photos)}
                  </td>
                  <td className={`${CELL} text-right tabular-nums`}>
                    {formatCount(row.linkOpens)}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <OpenLink row={row} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
