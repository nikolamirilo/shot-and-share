import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { env } from "@/lib/env";

export const ADMIN_COOKIE = "sas_admin";
export const ADMIN_SESSION_SECONDS = 12 * 60 * 60;

export function adminConfigured(): boolean {
  return Boolean(env.admin.username && env.admin.password);
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

// Hashing first gives equal lengths, which timingSafeEqual needs.
function sameText(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export function checkAdminCredentials(
  username: string,
  password: string,
): boolean {
  const expectedUser = env.admin.username;
  const expectedPassword = env.admin.password;
  if (!expectedUser || !expectedPassword) return false;

  const userOk = sameText(username, expectedUser);
  const passwordOk = sameText(password, expectedPassword);
  return userOk && passwordOk;
}

// The server secret stops a stolen cookie being used to guess the password offline.
function signingKey(): Buffer {
  return digest(
    [
      "admin-session-v1",
      env.admin.username ?? "",
      env.admin.password ?? "",
      env.supabase.secretKey ?? "",
    ].join("\0"),
  );
}

function sign(expires: number): string {
  return createHmac("sha256", signingKey())
    .update(`admin:${expires}`)
    .digest("base64url");
}

export function createAdminSession(now = Date.now()): string {
  const expires = Math.floor(now / 1000) + ADMIN_SESSION_SECONDS;
  return `${expires}.${sign(expires)}`;
}

export function verifyAdminSession(
  value: string | undefined,
  now = Date.now(),
): boolean {
  if (!value || !adminConfigured()) return false;

  const match = /^(\d{1,12})\.([A-Za-z0-9_-]+)$/.exec(value);
  if (!match) return false;

  const expires = Number(match[1]);
  if (expires * 1000 <= now) return false;

  return sameText(match[2], sign(expires));
}
