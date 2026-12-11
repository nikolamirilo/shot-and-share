import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ADMIN_SESSION_SECONDS,
  adminConfigured,
  checkAdminCredentials,
  createAdminSession,
  verifyAdminSession,
} from "@/lib/admin/session";
import { loadRevenue, planOf } from "@/lib/admin/stats";
import { formatCompactCount, formatMoney } from "@/utils/format";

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
