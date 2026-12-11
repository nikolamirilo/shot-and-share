import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  ADMIN_SESSION_SECONDS,
  adminConfigured,
  checkAdminCredentials,
  createAdminSession,
  verifyAdminSession,
} from "@/lib/admin/session";
import { planOf } from "@/lib/admin/stats";
import { formatCompactCount, formatMoney, formatMoneyList } from "@/utils/format";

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
    expect(formatMoneyList([
      { cents: 3800, currency: "EUR" },
      { cents: 1000, currency: "USD" },
    ])).toBe("€38 + US$10");
  });
});
