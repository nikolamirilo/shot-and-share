import "server-only";

import { type Appearance, resolveAppearance } from "@/lib/appearance";
import { type EventRow } from "@/types/db";
import { storageSummary } from "@/lib/events";
import { gateGuest, resolveGuestToken } from "@/lib/guards/guest";
import { type Tier, getTier } from "@/lib/tiers";
import { loadCoverUrls } from "@/lib/views/cover";
import { type GalleryPage, loadGalleryPage } from "@/lib/views/gallery-page";
import { DEFAULT_SORT, GALLERY_PAGE_SIZE } from "@/constants/gallery";

export type GuestPage =
  | { state: "unknown" }
  | { state: "closed"; eventName: string }
  | {
      state: "open";
      event: EventRow;
      tier: Tier;
      appearance: Appearance;
      remainingBytes: number;
      coverUrl: string | null;
      coverPreviewUrl: string | null;
      fullScreenCover: boolean;
      /** The wall's first page, so photos are in the HTML instead of a second trip. */
      gallery: GalleryPage | null;
    };

export async function loadGuestPage(token: string): Promise<GuestPage> {
  const ctx = await resolveGuestToken(token);
  if (!ctx) return { state: "unknown" };

  if (gateGuest(ctx.event).state !== "open") {
    return { state: "closed", eventName: ctx.event.name };
  }

  const event = ctx.event;
  const appearance = resolveAppearance(event);

  const [{ coverUrl, coverPreviewUrl }, gallery] = await Promise.all([
    loadCoverUrls(event, appearance),
    event.gallery_visible ? firstPage(event.id) : null,
  ]);

  return {
    state: "open",
    event,
    tier: getTier(event.tier),
    appearance,
    remainingBytes: storageSummary(event).remaining,
    coverUrl,
    coverPreviewUrl,
    fullScreenCover: appearance.cover === "full" && coverUrl !== null,
    gallery,
  };
}

// The wall loads it again itself if this fails, so a failure only costs the head start.
async function firstPage(eventId: string): Promise<GalleryPage | null> {
  try {
    return await loadGalleryPage(eventId, {
      pageSize: GALLERY_PAGE_SIZE,
      kind: "photo",
      sort: DEFAULT_SORT,
    });
  } catch (error) {
    console.error("[guest] first gallery page failed", { eventId, error });
    return null;
  }
}
