import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ADMIN_SESSION_SECONDS,
  adminConfigured,
  checkAdminCredentials,
  createAdminSession,
  verifyAdminSession,
} from "@/lib/admin/session";
import {
  countSeries,
  monthColumns,
  revenueColumns,
  revenueSeries,
  sumOf,
  weekColumns,
} from "@/components/admin/chart-columns";
import {
  loadRevenue,
  planOf,
  storageUse,
  weekStarts,
  type MonthRow,
} from "@/lib/admin/stats";
import {
  formatAverage,
  formatCompactCount,
  formatMoney,
  formatMoneyShort,
  formatShare,
} from "@/utils/format";

beforeEach(() => {
  process.env.ADMIN_USERNAME = "owner";
  process.env.ADMIN_PASSWORD = "correct horse battery";
});

afterEach(() => {
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD;
});

describe("admin credentials", () => {
  it("accepts only the exact username and password", () => {
    expect(checkAdminCredentials("owner", "correct horse battery")).toBe(true);
    expect(checkAdminCredentials("owner", "wrong")).toBe(false);
    expect(checkAdminCredentials("Owner", "correct horse battery")).toBe(false);
    expect(checkAdminCredentials("", "")).toBe(false);
  });

  it("stays locked when either variable is missing", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(adminConfigured()).toBe(false);
    expect(checkAdminCredentials("owner", "")).toBe(false);
  });
});

describe("admin session", () => {
  it("verifies a session it issued", () => {
    expect(verifyAdminSession(createAdminSession())).toBe(true);
  });

  it("rejects an expired session", () => {
    const now = Date.now();
    const session = createAdminSession(now);
    const later = now + (ADMIN_SESSION_SECONDS + 1) * 1000;
    expect(verifyAdminSession(session, later)).toBe(false);
  });

  it("rejects a session with a changed expiry or signature", () => {
    const [expires, signature] = createAdminSession().split(".");
    expect(verifyAdminSession(`${Number(expires) + 3600}.${signature}`)).toBe(false);
    expect(verifyAdminSession(`${expires}.${signature.slice(1)}`)).toBe(false);
    expect(verifyAdminSession("garbage")).toBe(false);
    expect(verifyAdminSession(undefined)).toBe(false);
  });

  it("signs every session out when the password changes", () => {
    const session = createAdminSession();
    process.env.ADMIN_PASSWORD = "a new password";
    expect(verifyAdminSession(session)).toBe(false);
  });

  it("rejects every session when admin access is switched off", () => {
    const session = createAdminSession();
    delete process.env.ADMIN_USERNAME;
    expect(verifyAdminSession(session)).toBe(false);
  });
});

describe("admin stats helpers", () => {
  it("sorts tier ids into plans, keeping unknown paid ids apart from free", () => {
    expect(planOf("free")).toBe("free");
    expect(planOf("prod_test_plus")).toBe("plus");
    expect(planOf("prod_test_pro")).toBe("pro");
    expect(planOf("12345")).toBe("other");
  });

  it("formats counts and money for the tiles", () => {
    expect(formatCompactCount(9_999)).toBe("9,999");
    expect(formatCompactCount(12_900)).toBe("12.9K");
    expect(formatMoney(1900, "EUR")).toBe("€19");
    expect(formatMoney(1950, "EUR")).toBe("€19.50");
    expect(formatMoney(195, "EUR")).toBe("€1.95");
  });

  it("formats averages and shares without losing small values", () => {
    expect(formatAverage(60)).toBe("60");
    expect(formatAverage(103 / 7)).toBe("14.7");
    expect(formatAverage(1234.4)).toBe("1,234");

    expect(formatShare(0)).toBe("0%");
    expect(formatShare(0.0005)).toBe("<0.1%");
    expect(formatShare(0.0058)).toBe("0.6%");
    expect(formatShare(0.02814)).toBe("2.8%");
    expect(formatShare(0.0996)).toBe("10%");
    expect(formatShare(0.426)).toBe("43%");
    expect(formatShare(1)).toBe("100%");
  });

  it("shortens money so it fits on a chart bar", () => {
    expect(formatMoneyShort(168, "EUR")).toBe("€1.68");
    expect(formatMoneyShort(900, "EUR")).toBe("€9");
    expect(formatMoneyShort(2350, "EUR")).toBe("€24");
    expect(formatMoneyShort(58900, "EUR")).toBe("€589");
    expect(formatMoneyShort(100_000, "EUR")).toBe("€1K");
    expect(formatMoneyShort(123_450, "EUR")).toBe("€1.2K");
  });
});

describe("weeks shown on the charts", () => {
  const keys = (now: string) =>
    weekStarts(new Date(now)).map((d) => d.toISOString().slice(0, 10));

  it("ends with the week in progress and starts each week on Monday (UTC)", () => {
    expect(keys("2026-12-11T08:04:00Z")).toEqual([
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
    ]);
  });

  it("turns over at midnight between Sunday and Monday", () => {
    expect(keys("2026-12-06T23:59:59Z").at(-1)).toBe("2026-11-30");
    expect(keys("2026-12-07T00:00:00Z").at(-1)).toBe("2026-12-07");
  });

  it("crosses a year boundary", () => {
    expect(keys("2027-01-01T12:00:00Z").slice(-2)).toEqual([
      "2026-12-21",
      "2026-12-28",
    ]);
  });
});

describe("storage use", () => {
  const GIB = 1024 ** 3;

  it("averages each event against its own quota, per plan and overall", () => {
    const use = storageUse([
      { tier: "free", storage_used_bytes: GIB / 2, storage_quota_bytes: GIB },
      { tier: "free", storage_used_bytes: 0, storage_quota_bytes: GIB },
      // An older Plus grant: 20 GB, not today's 10.
      {
        tier: "prod_test_plus",
        storage_used_bytes: String(2 * GIB),
        storage_quota_bytes: String(20 * GIB),
      },
      { tier: "retired", storage_used_bytes: 9 * GIB, storage_quota_bytes: 10 * GIB },
    ]);

    expect(use.byPlan.free).toEqual({ events: 2, usedBytes: GIB / 2, share: 0.25 });
    expect(use.byPlan.plus.share).toBeCloseTo(0.1);
    expect(use.byPlan.pro).toEqual({ events: 0, usedBytes: 0, share: null });
    expect(use.byPlan.other.share).toBeCloseTo(0.9);
    expect(use.share).toBeCloseTo((0.5 + 0 + 0.1 + 0.9) / 4);
    expect(use.nearFull).toBe(1);
  });

  it("leaves out an event with no quota instead of dividing by zero", () => {
    const use = storageUse([
      { tier: "free", storage_used_bytes: 10, storage_quota_bytes: 0 },
    ]);
    expect(use.share).toBeNull();
    expect(use.byPlan.free.events).toBe(0);
  });

  it("has no average without events", () => {
    expect(storageUse([])).toMatchObject({ share: null, nearFull: 0 });
  });
});

describe("chart columns", () => {
  const weeks = [
    "2026-11-02",
    "2026-11-09",
    "2026-11-16",
    "2026-11-23",
    "2026-11-30",
    "2026-12-07",
  ].map((key, i) => ({ key, events: i, uploads: i * 1000 }));

  const month = (key: string, cents: number | null): MonthRow => ({
    key,
    label: key,
    users: 2,
    upgrades: 1,
    revenue: cents === null ? null : { currency: "EUR", cents },
  });

  it("names the month once and marks the week in progress", () => {
    const columns = weekColumns(weeks, (week) => week.events);

    expect(columns.map((c) => c.tick)).toEqual([
      "2 Nov",
      "9",
      "16",
      "23",
      "30",
      "7 Dec",
    ]);
    expect(columns[0].period).toBe("2 to 8 Nov");
    expect(columns[4].period).toBe("30 Nov to 6 Dec");
    expect(columns.map((c) => c.partial)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(sumOf(columns)).toBe(15);
  });

  it("shortens a large count on the bar and keeps it whole in the readout", () => {
    const column = weekColumns(weeks, (week) => week.uploads * 3).at(-1);
    expect(column).toMatchObject({ value: 15_000, label: "15K", exact: "15,000" });
  });

  it("draws months oldest first, with the current month in progress", () => {
    const columns = monthColumns(
      [month("2026-12", 0), month("2026-11", 0), month("2026-10", 0)],
      (row) => row.users,
    );

    expect(columns.map((c) => c.tick)).toEqual(["Oct", "Nov", "Dec"]);
    expect(columns.at(-1)).toMatchObject({
      period: "December 2026",
      partial: true,
      value: 2,
    });
    expect(columns[0].partial).toBe(false);
  });

  it("draws revenue from Creem's monthly figures", () => {
    const columns = revenueColumns([month("2026-12", 123_450), month("2026-11", 168)]);

    expect(columns?.map((c) => [c.tick, c.label, c.exact])).toEqual([
      ["Nov", "€1.68", "€1.68"],
      ["Dec", "€1.2K", "€1,234.50"],
    ]);
  });

  it("draws no revenue bars when Creem could not be read", () => {
    expect(revenueColumns([month("2026-12", null)])).toBeNull();
  });

  const name = { key: "k", label: "Label", title: "Title" };

  it("sums a count for its tab, short on the tab and whole in the readout", () => {
    const series = countSeries(name, weekColumns(weeks, (week) => week.uploads * 3));
    expect(series).toMatchObject({ figure: "45K", total: "45,000" });
  });

  it("sums revenue for its tab", () => {
    const series = revenueSeries(name, [month("2026-12", 123_450), month("2026-11", 168)]);
    expect(series).toMatchObject({ figure: "€1.2K", total: "€1,236.18" });
    expect(series.note).toBeUndefined();
    expect(series.columns).toHaveLength(2);
  });

  it("shows why there are no revenue bars", () => {
    const series = revenueSeries(name, [month("2026-12", null)], "Creem did not answer");
    expect(series).toMatchObject({ figure: "–", columns: [], note: "Creem did not answer" });
  });
});

describe("revenue from Creem", () => {
  const since = new Date("2026-07-01T00:00:00Z");
  const now = new Date("2026-12-11T12:00:00Z");

  function stats(totals: { gross: number; net: number; payments: number }, periods?: unknown[]) {
    return {
      store_id: "sto_1",
      totals: {
        totalProducts: 4,
        totalSubscriptions: 0,
        totalCustomers: 7,
        totalPayments: totals.payments,
        activeSubscriptions: 0,
        totalRevenue: totals.gross,
        totalNetRevenue: totals.net,
        netMonthlyRecurringRevenue: 0,
        monthlyRecurringRevenue: 0,
      },
      ...(periods ? { periods } : {}),
    };
  }

  beforeEach(() => {
    delete process.env.CREEM_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.CREEM_API_KEY;
  });

  it("asks nothing of Creem when it is not set up", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { revenue, byMonth } = await loadRevenue(since, now);
    expect(revenue).toEqual({ state: "unset" });
    expect(byMonth.size).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("uses Creem's own totals, which already have discount codes taken off", async () => {
    process.env.CREEM_API_KEY = "creem_live_key";
    const fetchSpy = vi.fn(async (url: string) => {
      const monthly = new URL(url).searchParams.has("interval");
      const body = monthly
        ? stats({ gross: 179, net: 120, payments: 7 }, [
            { timestamp: Date.UTC(2026, 7, 1), grossRevenue: 0, netRevenue: 0 },
            { timestamp: Date.UTC(2026, 9, 1), grossRevenue: 179, netRevenue: 120 },
          ])
        : stats({ gross: 179, net: 120, payments: 7 });
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    const { revenue, byMonth } = await loadRevenue(since, now);
    expect(revenue).toEqual({
      state: "ok",
      gross: { currency: "EUR", cents: 179 },
      net: { currency: "EUR", cents: 120 },
      payments: 7,
      testMode: false,
    });
    expect(byMonth.get("2026-08")).toBe(0);
    expect(byMonth.get("2026-10")).toBe(179);

    const calls = fetchSpy.mock.calls as unknown as [string, RequestInit][];
    const urls = calls.map(([url]) => new URL(url));
    expect(urls.map((url) => `${url.origin}${url.pathname}`)).toEqual([
      "https://api.creem.io/v1/stats/summary",
      "https://api.creem.io/v1/stats/summary",
    ]);
    expect(urls.every((url) => url.searchParams.get("currency") === "EUR")).toBe(true);
    const monthly = urls.find((url) => url.searchParams.has("interval"))!;
    expect(monthly.searchParams.get("interval")).toBe("month");
    expect(monthly.searchParams.get("startDate")).toBe(String(since.getTime()));
    expect(monthly.searchParams.get("endDate")).toBe(String(now.getTime()));
    expect(calls[0][1].headers).toMatchObject({ "x-api-key": "creem_live_key" });
  });

  it("marks test-mode figures", async () => {
    process.env.CREEM_API_KEY = "creem_test_key";
    const fetchSpy = vi.fn<(url: string) => Promise<Response>>(
      async () => new Response(JSON.stringify(stats({ gross: 0, net: 0, payments: 0 }, []))),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const { revenue } = await loadRevenue(since, now);
    expect(revenue).toMatchObject({ state: "ok", testMode: true });
    expect(fetchSpy.mock.calls[0]?.[0]).toMatch(/^https:\/\/test-api\.creem\.io\//);
  });

  it("says Creem did not answer instead of showing a wrong figure", async () => {
    process.env.CREEM_API_KEY = "creem_live_key";
    vi.spyOn(console, "error").mockImplementation(() => {});

    vi.stubGlobal("fetch", vi.fn(async () => new Response("Unauthorized", { status: 401 })));
    expect((await loadRevenue(since, now)).revenue).toEqual({ state: "failed" });

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ totals: {} }))));
    expect((await loadRevenue(since, now)).revenue).toEqual({ state: "failed" });

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    expect((await loadRevenue(since, now)).revenue).toEqual({ state: "failed" });
  });
});
