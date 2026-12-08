import archiver from "archiver";
import { PassThrough } from "node:stream";

import { ApiError, fail, handle, ok } from "@/lib/api";
import { listGuestMediaOldestFirst } from "@/lib/db/media-repo";
import { enforceRateLimit } from "@/lib/guards/rate-limit";
import { zipEntryName } from "@/utils/media-name";
import { requireOwnedEvent } from "@/lib/guards/host-api";
import { archiveKey, scopeOfEvent } from "@/lib/media";
import { LIMITS } from "@/constants/limits";
import { storage } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_ARCHIVE_BUILDS } from "@/lib/tiers";
import { type EventRow, type MediaRow } from "@/types/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Vercel Pro ceiling. A 30 GB archive will outrun this. */
export const maxDuration = 300;

function archiveIsFresh(event: EventRow, newestMediaAt: string | null): boolean {
  if (!event.archive_key || !event.archive_built_at) return false;
  if (!newestMediaAt) return true;
  return new Date(event.archive_built_at) >= new Date(newestMediaAt);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const { id } = await params;
    const event = await requireOwnedEvent(id);

    if (!event.archive_key) {
      return ok({ ready: false, builds: event.archive_builds });
    }
    return ok({
      ready: true,
      builds: event.archive_builds,
      builtAt: event.archive_built_at,
      sizeBytes: event.archive_size_bytes,
      url: await downloadUrl(event, event.archive_key),
    });
  });
}

/**
 * The one "Download everything" action: hands back the stored ZIP, rebuilding it first
 * only when photos arrived since or the bucket has expired it.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const { id } = await params;
    const event = await requireOwnedEvent(id);
    const admin = createAdminClient();

    const media = await listGuestMediaOldestFirst(admin, event.id);
    if (media.length === 0) {
      throw new ApiError("bad_request", "There is nothing to download yet.");
    }

    const newest = media[media.length - 1].created_at;

    // The lifecycle rule deletes archives after 30 days but leaves the key on the event.
    const stored =
      event.archive_key && (await storage.head(event.archive_key))
        ? event.archive_key
        : null;

    const current = {
      rebuilt: false,
      builds: event.archive_builds,
      builtAt: event.archive_built_at,
      sizeBytes: event.archive_size_bytes,
    };

    if (stored && archiveIsFresh(event, newest)) {
      return ok({ ...current, url: await downloadUrl(event, stored) });
    }

    if (event.archive_builds >= MAX_ARCHIVE_BUILDS) {
      if (stored) {
        return ok({ ...current, stale: true, url: await downloadUrl(event, stored) });
      }
      return fail(
        "rate_limited",
        `This event has been packaged ${MAX_ARCHIVE_BUILDS} times, which is the limit, and the last ZIP has expired.`,
        { builds: event.archive_builds },
      );
    }

    enforceRateLimit(
      LIMITS.archive,
      `archive:${event.id}`,
      "A ZIP is already being built for this event.",
    );

    const key = archiveKey(scopeOfEvent(event));
    await buildArchive(key, event, media);

    const head = await storage.head(key);
    const builtAt = new Date().toISOString();
    await admin
      .from("events")
      .update({
        archive_key: key,
        archive_built_at: builtAt,
        archive_size_bytes: head?.size ?? null,
        archive_builds: event.archive_builds + 1,
      })
      .eq("id", event.id);

    return ok({
      rebuilt: true,
      builds: event.archive_builds + 1,
      builtAt,
      sizeBytes: head?.size ?? null,
      url: await downloadUrl(event, key),
    });
  });
}

function downloadUrl(event: EventRow, key: string): Promise<string> {
  return storage.presignDownload({
    key,
    expiresInSeconds: 900,
    downloadName: `${slug(event.name)}.zip`,
  });
}

async function buildArchive(key: string, event: EventRow, media: MediaRow[]) {
  const zip = archiver("zip", {
    // Photos and videos are already compressed; deflating again just burns CPU.
    zlib: { level: 0 },
    store: true,
  });
  const pass = new PassThrough();
  zip.pipe(pass);

  const uploading = storage.put({
    key,
    body: pass,
    contentType: "application/zip",
    // The lifecycle rule expires archives on this tag. A prefix filter cannot work: S3
    // prefix filters are literal, and events/*/archive/ is not expressible.
    tags: { kind: "archive" },
  });

  const failures: string[] = [];
  zip.on("warning", (err) => console.warn("[archive]", err));

  for (const [index, row] of media.entries()) {
    try {
      const stream = await storage.getStream(row.media_key);
      zip.append(stream, { name: entryName(event, row, index) });
    } catch (err) {
      failures.push(row.id);
      console.error("[archive] skipped", row.id, err);
    }
  }

  zip.append(README_TEXT, { name: `${slug(event.name)}/README.txt` });

  if (failures.length > 0) {
    zip.append(
      `These ${failures.length} files could not be read and were left out:\n${failures.join("\n")}\n`,
      { name: "MISSING.txt" },
    );
  }

  await zip.finalize();
  await uploading;
}

const README_TEXT = `Your photos from Shot & Share
============================

Everything guests uploaded is in this folder, named by the time it was taken.

Photos are here at the full resolution they were taken at, as JPEGs - so they
print at any size, crop without falling apart, and open on Windows, Chrome and
Firefox as well as on an iPhone. Anything that arrived in Apple's HEIC format
has been converted.

Videos have been converted to MP4 so they play on anything.
`;

function entryName(event: EventRow, row: MediaRow, index: number): string {
  return `${slug(event.name)}/${zipEntryName(row, index, 4)}`;
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "event"
  );
}
