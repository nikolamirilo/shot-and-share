"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { LIMITS } from "@/constants/limits";
import type { ActionState } from "@/lib/actions/types";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_SECONDS,
  adminConfigured,
  checkAdminCredentials,
  createAdminSession,
} from "@/lib/admin/session";
import { env } from "@/lib/env";
import { clientIp, rateLimit } from "@/lib/ratelimit";

const signInSchema = z.object({
  username: z.string().min(1, "Enter the username.").max(200),
  password: z.string().min(1, "Enter the password.").max(200),
});

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "strict" as const,
    path: "/admin",
    maxAge,
  };
}

export async function adminSignIn(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!adminConfigured()) {
    return { error: "Admin access is not set up on this deployment." };
  }

  const parsed = signInSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { limit, window } = LIMITS.adminSignIn;
  const ip = clientIp(await headers());
  if (!rateLimit(`adminSignIn:${ip}`, limit, window).ok) {
    return { error: "Too many attempts. Wait a few minutes and try again." };
  }

  if (!checkAdminCredentials(parsed.data.username, parsed.data.password)) {
    return { error: "That username and password don't match." };
  }

  const store = await cookies();
  store.set(
    ADMIN_COOKIE,
    createAdminSession(),
    cookieOptions(ADMIN_SESSION_SECONDS),
  );
  redirect("/admin");
}

export async function adminSignOut(): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_COOKIE, "", cookieOptions(0));
  redirect("/admin/login");
}
