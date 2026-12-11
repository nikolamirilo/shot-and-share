import "server-only";

import { cache } from "react";

import { type EventRow } from "@/types/db";
import { hasSupabase } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, looksLikeToken } from "@/lib/tokens";

export interface GuestContext {
  event: EventRow;
  tokenId: string;
}

/** Cached per render, so a page and its metadata share one lookup. */
export const resolveGuestToken = cache(lookUpGuestToken);

async function lookUpGuestToken(token: string): Promise<GuestContext | null> {
  if (!looksLikeToken(token)) return null;

  if (!hasSupabase) {
    console.error("[guest] Supabase is not configured; refusing every link.");
    return null;
  }

  // The event comes along in the same query: the database is a round trip away.
  const { data } = await createAdminClient()
    .from("event_tokens")
    .select("id, revoked, events(*)")
    .eq("token_hash", hashToken(token))
    .maybeSingle();

  const row = data as { id: string; revoked: boolean; events: EventRow | null } | null;
  if (!row || row.revoked || !row.events) return null;
  return { event: row.events, tokenId: row.id };
}
