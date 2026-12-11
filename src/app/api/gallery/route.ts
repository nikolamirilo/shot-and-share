import { ApiError, handle, ok } from "@/lib/api";
import { listVisibleGuestMediaByIds } from "@/lib/db/media-repo";
import { enforceRateLimit } from "@/lib/guards/rate-limit";
import { requireVisibleGallery } from "@/lib/guards/guest";
import { coercePageSize, coerceSort } from "@/utils/media-view";
import { toMediaViews } from "@/lib/media/view";
import { LIMITS } from "@/constants/limits";
import { clientIp } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadGalleryPage } from "@/lib/views/gallery-page";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IDS = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Never calls ListObjects: LIST is billed at the expensive request rate. */
export async function GET(request: Request) {
  return handle(async () => {
    const url = new URL(request.url);
    const token = url.searchParams.get("token") ?? "";
    const before = url.searchParams.get("before");
    const kindParam = url.searchParams.get("kind");
    const kind =
      kindParam === "photo" || kindParam === "video" ? kindParam : null;
    const sort = coerceSort(url.searchParams.get("sort"));
    const pageSize = coercePageSize(url.searchParams.get("limit"));
    const idsParam = url.searchParams.get("ids");

    enforceRateLimit(
      LIMITS.guestPage,
      `gallery:${clientIp(request.headers)}`,
      "Slow down a moment.",
    );

    const ctx = await requireVisibleGallery(token);

    const admin = createAdminClient();

    if (idsParam !== null) {
      const ids = idsParam.split(",").filter((id) => UUID.test(id));
      if (ids.length > MAX_IDS) {
        throw new ApiError(
          "bad_request",
          `Ask for at most ${MAX_IDS} at a time.`,
        );
      }
      const rows = await listVisibleGuestMediaByIds(admin, ctx.event.id, ids);
      return ok(
        { items: await toMediaViews(rows), nextCursor: null },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    const page = await loadGalleryPage(ctx.event.id, {
      before,
      pageSize,
      kind,
      sort,
    });

    return ok(
      page,
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  });
}
