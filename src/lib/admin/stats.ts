import "server-only";

import { countGuestMediaExact } from "@/lib/db/media-repo";
import { env, hasCreem } from "@/lib/env";
import { getActiveShareTokens } from "@/lib/events";
import { getStoreStats } from "@/lib/payments/creem";
import { createAdminClient } from "@/lib/supabase/admin";
import { TIERS, type PlanKey } from "@/lib/tiers";
import { shareUrl } from "@/lib/tokens";
import { type EventStatus } from "@/types/db";

type Admin = ReturnType<typeof createAdminClient>;

// PostgREST returns at most 1,000 rows per request.
const PAGE = 1000;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

export const MONTHS_SHOWN = 6;
/**
 * A Free event and its uploads are deleted about six weeks after it is created, so
 * weeks further back would count low.
 */
export const WEEKS_SHOWN = 6;
/** The share of its storage at which an event counts as nearly full. */
export const NEAR_FULL = 0.8;
export const EVENTS_PER_PAGE = 25;

/** Creem converts its totals into this currency. */
const REVENUE_CURRENCY = "EUR";

/** "other" is a paid row whose tier id is no longer configured. */
export type PlanBucket = PlanKey | "other";
export type PlanFilter = "all" | "free" | "paid";

export interface Money {
  currency: string;
  cents: number;
}

export type Revenue =
  | { state: "ok"; gross: Money; net: Money; payments: number; testMode: boolean }
  | { state: "unset" }
  | { state: "failed" };

export interface MonthRow {
  key: string;
  label: string;
  users: number;
  events: number;
  upgrades: number;
  /** Null when Creem could not be read. */
  revenue: Money | null;
}

export interface WeekRow {
  /** The Monday the week starts on (UTC), as yyyy-mm-dd. */
  key: string;
  users: number;
  events: number;
  uploads: number;
}

export interface PlanStorage {
  events: number;
  usedBytes: number;
  /** Mean share of its own storage an event has filled, 0 to 1. Null without events. */
  share: number | null;
}

export interface StorageUse {
  share: number | null;
  byPlan: Record<PlanBucket, PlanStorage>;
  nearFull: number;
}

export interface AdminStats {
  users: { total: number; last30: number; last7: number };
  events: {
    total: number;
    active: number;
    expired: number;
    last30: number;
    plans: Record<PlanBucket, number>;
  };
  media: {
    photos: number;
    videos: number;
    storageBytes: number;
    linkOpens: number;
  };
  /** Averages over the events on record. Null when there are none. */
  perEvent: { photos: number; videos: number; linkOpens: number } | null;
  storage: StorageUse;
  sales: { revenue: Revenue; refunds: number };
  /** Newest first. */
  months: MonthRow[];
  /** Oldest first, ending with the week in progress. */
  weeks: WeekRow[];
}

export interface AdminEventRow {
  id: string;
  name: string;
  plan: PlanBucket;
  status: EventStatus;
  createdAt: string;
  expiresAt: string | null;
  linkOpens: number;
  photos: number;
  host: { email: string | null; name: string | null } | null;
  link: string | null;
}

export interface AdminEventPage {
  rows: AdminEventRow[];
  total: number;
  page: number;
  pages: number;
}

export function planOf(tier: string): PlanBucket {
  if (tier === TIERS.free.id) return "free";
  if (tier === TIERS.plus.id) return "plus";
  if (tier === TIERS.pro.id) return "pro";
  return "other";
}

type Result<T> = PromiseLike<{
  data: T[] | null;
  error: { message: string } | null;
}>;

async function readAll<T>(
  page: (from: number, to: number) => Result<T>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

async function count(
  query: PromiseLike<{
    count: number | null;
    error: { message: string } | null;
  }>,
): Promise<number> {
  const { count: value, error } = await query;
  if (error) throw new Error(error.message);
  return value ?? 0;
}

const MONTH_LABEL = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function monthOf(at: string | number): string {
  return new Date(at).toISOString().slice(0, 7);
}

/** Mondays at 00:00 UTC, oldest first, ending with the week `now` is in. */
export function weekStarts(now: Date, weeks = WEEKS_SHOWN): Date[] {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const monday = today - ((now.getUTCDay() + 6) % 7) * DAY_MS;
  return Array.from(
    { length: weeks },
    (_, i) => new Date(monday - (weeks - 1 - i) * WEEK_MS),
  );
}

/**
 * Each event is measured against its own quota, not the plan's current one: older
 * rows were granted a different amount.
 */
export function storageUse(
  events: {
    tier: string;
    storage_used_bytes: number | string;
    storage_quota_bytes: number | string;
  }[],
): StorageUse {
  const empty = () => ({ events: 0, usedBytes: 0, shares: 0 });
  const plans = { free: empty(), plus: empty(), pro: empty(), other: empty() };
  const all = empty();
  let nearFull = 0;

  for (const event of events) {
    const used = Number(event.storage_used_bytes);
    const quota = Number(event.storage_quota_bytes);
    if (!(quota > 0)) continue;

    const share = used / quota;
    for (const sum of [all, plans[planOf(event.tier)]]) {
      sum.events += 1;
      sum.usedBytes += used;
      sum.shares += share;
    }
    if (share >= NEAR_FULL) nearFull += 1;
  }

  const mean = (sum: { events: number; shares: number }) =>
    sum.events > 0 ? sum.shares / sum.events : null;
  const plan = (key: PlanBucket): PlanStorage => ({
    events: plans[key].events,
    usedBytes: plans[key].usedBytes,
    share: mean(plans[key]),
  });

  return {
    share: mean(all),
    byPlan: {
      free: plan("free"),
      plus: plan("plus"),
      pro: plan("pro"),
      other: plan("other"),
    },
    nearFull,
  };
}

/**
 * Read from Creem, not from `purchases`: those rows can be granted by hand at list
 * price, while Creem knows what each customer paid after their discount code.
 */
export async function loadRevenue(
  since: Date,
  now: Date,
): Promise<{ revenue: Revenue; byMonth: Map<string, number> }> {
  if (!hasCreem()) return { revenue: { state: "unset" }, byMonth: new Map() };

  try {
    const [allTime, recent] = await Promise.all([
      getStoreStats({ currency: REVENUE_CURRENCY }),
      getStoreStats({
        currency: REVENUE_CURRENCY,
        range: { start: since, end: now, interval: "month" },
      }),
    ]);

    const byMonth = new Map<string, number>();
    for (const period of recent.periods) {
      const key = monthOf(period.start);
      byMonth.set(key, (byMonth.get(key) ?? 0) + period.grossCents);
    }

    return {
      revenue: {
        state: "ok",
        gross: { currency: REVENUE_CURRENCY, cents: allTime.grossCents },
        net: { currency: REVENUE_CURRENCY, cents: allTime.netCents },
        payments: allTime.payments,
        testMode: env.creem.isTestMode,
      },
      byMonth,
    };
  } catch (error) {
    console.error("[admin] could not read revenue from Creem", error);
    return { revenue: { state: "failed" }, byMonth: new Map() };
  }
}

export async function loadAdminStats(now = new Date()): Promise<AdminStats> {
  const admin = createAdminClient();

  const firstMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS_SHOWN - 1), 1),
  );
  const since = firstMonth.toISOString();
  const weekStart = weekStarts(now);

  const [
    userTotal,
    recentUsers,
    events,
    photos,
    videos,
    purchases,
    sales,
    weeklyUploads,
  ] = await Promise.all([
    count(admin.from("profiles").select("id", { count: "exact", head: true })),
    // Six months back, which also covers the weeks shown.
    readAll((from, to) =>
      admin
        .from("profiles")
        .select("created_at")
        .gte("created_at", since)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    readAll((from, to) =>
      admin
        .from("events")
        .select(
          "tier, status, storage_used_bytes, storage_quota_bytes, link_opens, created_at",
        )
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    countMedia(admin, "photo"),
    countMedia(admin, "video"),
    readAll((from, to) =>
      admin
        .from("purchases")
        .select("product, status, created_at")
        // Test grants from the development checkout.
        .neq("provider", "mock")
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    loadRevenue(firstMonth, now),
    Promise.all(
      weekStart.map((start) =>
        countUploads(admin, start, new Date(start.getTime() + WEEK_MS)),
      ),
    ),
  ]);

  const months = new Map<
    string,
    { users: number; events: number; upgrades: number }
  >();
  for (let i = 0; i < MONTHS_SHOWN; i++) {
    const d = new Date(
      Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + i, 1),
    );
    months.set(d.toISOString().slice(0, 7), { users: 0, events: 0, upgrades: 0 });
  }

  const weeks: WeekRow[] = weekStart.map((start, i) => ({
    key: start.toISOString().slice(0, 10),
    users: 0,
    events: 0,
    uploads: weeklyUploads[i],
  }));
  const weekOf = (iso: string): WeekRow | undefined =>
    weeks[
      Math.floor((new Date(iso).getTime() - weekStart[0].getTime()) / WEEK_MS)
    ];

  const last30 = now.getTime() - 30 * DAY_MS;
  const last7 = now.getTime() - 7 * DAY_MS;
  const isAfter = (iso: string, t: number) => new Date(iso).getTime() >= t;

  let users30 = 0;
  let users7 = 0;
  for (const user of recentUsers) {
    if (isAfter(user.created_at, last30)) users30 += 1;
    if (isAfter(user.created_at, last7)) users7 += 1;
    const month = months.get(monthOf(user.created_at));
    if (month) month.users += 1;
    const week = weekOf(user.created_at);
    if (week) week.users += 1;
  }

  const plans: Record<PlanBucket, number> = { free: 0, plus: 0, pro: 0, other: 0 };
  let active = 0;
  let expired = 0;
  let events30 = 0;
  let storageBytes = 0;
  let linkOpens = 0;
  for (const event of events) {
    plans[planOf(event.tier)] += 1;
    if (event.status === "active") active += 1;
    if (event.status === "expired") expired += 1;
    if (isAfter(event.created_at, last30)) events30 += 1;
    storageBytes += Number(event.storage_used_bytes);
    linkOpens += Number(event.link_opens);
    const month = months.get(monthOf(event.created_at));
    if (month) month.events += 1;
    const week = weekOf(event.created_at);
    if (week) week.events += 1;
  }

  let refunds = 0;
  for (const purchase of purchases) {
    if (purchase.status === "refunded") refunds += 1;
    if (purchase.status !== "paid") continue;

    const month = months.get(monthOf(purchase.created_at));
    if (month && (purchase.product === "plus" || purchase.product === "pro")) {
      month.upgrades += 1;
    }
  }

  return {
    users: { total: userTotal, last30: users30, last7: users7 },
    events: {
      total: events.length,
      active,
      expired,
      last30: events30,
      plans,
    },
    media: { photos, videos, storageBytes, linkOpens },
    perEvent:
      events.length > 0
        ? {
            photos: photos / events.length,
            videos: videos / events.length,
            linkOpens: linkOpens / events.length,
          }
        : null,
    storage: storageUse(events),
    sales: { revenue: sales.revenue, refunds },
    months: [...months]
      .map(([key, month]) => ({
        key,
        label: MONTH_LABEL.format(new Date(`${key}-01T00:00:00Z`)),
        users: month.users,
        events: month.events,
        upgrades: month.upgrades,
        revenue:
          sales.revenue.state === "ok"
            ? { currency: REVENUE_CURRENCY, cents: sales.byMonth.get(key) ?? 0 }
            : null,
      }))
      .reverse(),
    weeks,
  };
}

function countMedia(admin: Admin, kind: "photo" | "video") {
  return count(
    admin
      .from("media")
      .select("id", { count: "exact", head: true })
      .eq("status", "ready")
      .eq("source", "guest")
      .eq("kind", kind),
  );
}

function countUploads(admin: Admin, from: Date, to: Date) {
  return count(
    admin
      .from("media")
      .select("id", { count: "exact", head: true })
      .eq("status", "ready")
      .eq("source", "guest")
      .gte("created_at", from.toISOString())
      .lt("created_at", to.toISOString()),
  );
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function eventsQuery(
  admin: Admin,
  plan: PlanFilter,
  search: string,
  head: boolean,
) {
  let query = admin
    .from("events")
    .select(
      "id, owner_id, name, tier, status, expires_at, link_opens, created_at",
      { count: "exact", head },
    );
  if (plan === "free") query = query.eq("tier", TIERS.free.id);
  if (plan === "paid") query = query.neq("tier", TIERS.free.id);
  if (search) query = query.ilike("name", `%${escapeLike(search)}%`);
  return query;
}

async function loadHosts(admin: Admin, ownerIds: string[]) {
  const hosts = new Map<string, { email: string | null; name: string | null }>();
  if (ownerIds.length === 0) return hosts;

  const { data, error } = await admin
    .from("profiles")
    .select("id, email, full_name")
    .in("id", ownerIds);
  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    hosts.set(row.id, { email: row.email, name: row.full_name });
  }
  return hosts;
}

export async function listAdminEvents({
  plan,
  search,
  page,
}: {
  plan: PlanFilter;
  search: string;
  page: number;
}): Promise<AdminEventPage> {
  const admin = createAdminClient();

  // Counted first so an out-of-range page lands on the last real one.
  const total = await count(eventsQuery(admin, plan, search, true));
  const pages = Math.max(1, Math.ceil(total / EVENTS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * EVENTS_PER_PAGE;

  const { data, error } = await eventsQuery(admin, plan, search, false)
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + EVENTS_PER_PAGE - 1);
  if (error) throw new Error(error.message);
  const events = data ?? [];

  const [hosts, tokens, photos] = await Promise.all([
    loadHosts(admin, [...new Set(events.map((event) => event.owner_id))]),
    getActiveShareTokens(events.map((event) => event.id)),
    Promise.all(events.map((event) => countGuestMediaExact(admin, event.id))),
  ]);

  return {
    total,
    pages,
    page: current,
    rows: events.map((event, i) => {
      const token = tokens.get(event.id);
      return {
        id: event.id,
        name: event.name,
        plan: planOf(event.tier),
        status: event.status,
        createdAt: event.created_at,
        expiresAt: event.expires_at,
        linkOpens: event.link_opens,
        photos: photos[i],
        host: hosts.get(event.owner_id) ?? null,
        link: token ? shareUrl(env.siteUrl, token) : null,
      };
    }),
  };
}
