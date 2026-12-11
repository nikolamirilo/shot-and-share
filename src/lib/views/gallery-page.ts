import "server-only";

import { type GallerySort } from "@/constants/gallery";
import { countVisibleGuestMedia, listGuestPage } from "@/lib/db/media-repo";
import { toMediaViews } from "@/lib/media/view";
import { createAdminClient } from "@/lib/supabase/admin";
import type { GalleryCounts } from "@/types/gallery";
import { type MediaKind } from "@/types/db";
import { type MediaView } from "@/types/media";

export interface GalleryPage {
  items: MediaView[];
  nextCursor: string | null;
  total: number | null;
  counts: GalleryCounts;
}

/** One page of the guest wall, with the counts for its tabs. */
export async function loadGalleryPage(
  eventId: string,
  options: {
    before?: string | null;
    pageSize: number;
    kind: MediaKind | null;
    sort: GallerySort;
  },
): Promise<GalleryPage> {
  const admin = createAdminClient();
  const [{ rows, nextCursor }, photos, videos] = await Promise.all([
    listGuestPage(admin, { eventId, ...options }),
    countVisibleGuestMedia(admin, eventId, "photo"),
    countVisibleGuestMedia(admin, eventId, "video"),
  ]);

  const total =
    options.kind === "photo"
      ? photos
      : options.kind === "video"
        ? videos
        : photos === null || videos === null
          ? null
          : photos + videos;

  return {
    items: await toMediaViews(rows),
    nextCursor,
    total,
    counts: { photo: photos, video: videos },
  };
}
