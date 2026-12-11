import archiver, { type Archiver } from "archiver";
import { once } from "node:events";
import { PassThrough, Readable } from "node:stream";

import { DOWNLOAD_BATCH } from "@/constants/gallery";
import { ApiError, handle, ok } from "@/lib/api";
import { requireVisibleGallery } from "@/lib/guards/guest";
import { storage } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { type MediaRow } from "@/types/db";
import { zipEntryName } from "@/utils/media-name";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** The most this Vercel plan allows. */
export const maxDuration = 300;

const PATH = "/api/photos/download";

type ZipRow = Pick<MediaRow, "id" | "media_key" | "created_at">;

/** Checks the selection, then hands back a link the browser downloads itself. */
export async function POST(request: Request) {
  return handle(async () => {
    let body: { token?: unknown; ids?: unknown; name?: unknown };
    try {
      body = await request.json();
    } catch {
      throw new ApiError("bad_request", "Expected a JSON body.");
    }

    const { token, rows } = await selectedRows(body.token, body.ids);
    const query = new URLSearchParams({
      token,
      ids: rows.map((row) => row.id).join(","),
      name: zipName(body.name),
    });
    return ok({ url: `${PATH}?${query}`, count: rows.length });
  });
}

export async function GET(request: Request) {
  return handle(async () => {
    const query = new URL(request.url).searchParams;
    const { rows } = await selectedRows(
      query.get("token"),
      query.get("ids")?.split(",") ?? [],
    );
    return zipResponse(rows, `${zipName(query.get("name"))}.zip`);
  });
}

async function selectedRows(
  token: unknown,
  ids: unknown,
): Promise<{ token: string; rows: ZipRow[] }> {
  if (!token || typeof token !== "string") {
    throw new ApiError("bad_request", "Missing share token.");
  }
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ApiError("bad_request", "No photos selected.");
  }
  if (ids.length > DOWNLOAD_BATCH) {
    throw new ApiError(
      "bad_request",
      `Select at most ${DOWNLOAD_BATCH} photos at once.`,
    );
  }

  const ctx = await requireVisibleGallery(token);
  const { data } = await createAdminClient()
    .from("media")
    .select("id, media_key, created_at")
    .in("id", ids.filter((id) => typeof id === "string"))
    .eq("event_id", ctx.event.id)
    .eq("status", "ready");

  const rows = (data as ZipRow[] | null) ?? [];
  if (rows.length === 0) {
    throw new ApiError("not_found", "No photos found.");
  }
  return { token, rows };
}

function zipResponse(rows: ZipRow[], filename: string): Response {
  // Photos and videos are already compressed; deflating again just burns CPU.
  const zip = archiver("zip", { store: true });
  const pass = new PassThrough();
  zip.pipe(pass);

  zip.on("warning", (err) => console.warn("[photos/download]", err));
  zip.on("error", (err) => {
    console.error("[photos/download]", err);
    pass.destroy(err);
  });

  // Closes early when the guest cancels the download.
  const stop = new AbortController();
  pass.on("close", () => stop.abort());

  // Not awaited: the response has to start flowing for the ZIP to make progress.
  void addOneByOne(zip, rows, stop.signal).catch((err) => {
    if (stop.signal.aborted) return;
    console.error("[photos/download]", err);
    pass.destroy(err);
  });

  return new Response(Readable.toWeb(pass) as unknown as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * One photo at a time into the ZIP, with the next few already opening: archiver reads
 * every stream it is handed, and the S3 client allows 50 connections, so handing it
 * them all hung any selection past 50.
 */
const OPEN_AHEAD = 3;

async function addOneByOne(zip: Archiver, rows: ZipRow[], signal: AbortSignal) {
  const failures: string[] = [];
  const opening = new Map<number, Promise<Readable>>();

  const open = (index: number) => {
    if (index >= rows.length || opening.has(index)) return;
    const stream = storage.getStream(rows[index].media_key);
    stream.catch(() => {});
    opening.set(index, stream);
  };

  try {
    for (const [index, row] of rows.entries()) {
      signal.throwIfAborted();
      for (let next = index; next <= index + OPEN_AHEAD; next++) open(next);

      let stream: Readable;
      try {
        stream = await opening.get(index)!;
      } catch (err) {
        failures.push(row.id);
        console.error("[photos/download] skipped", row.id, err);
        continue;
      } finally {
        opening.delete(index);
      }

      // Archiver never notices a source that fails halfway, and would wait on it forever.
      stream.once("error", (err) => zip.destroy(err));
      const added = once(zip, "entry", { signal });
      zip.append(stream, { name: zipEntryName(row, index, 3) });
      try {
        await added;
      } catch (err) {
        stream.destroy();
        throw err;
      }
    }
  } finally {
    // A cancelled download must not leave connections open.
    for (const pending of opening.values()) {
      pending.then((stream) => stream.destroy(), () => {});
    }
  }

  if (failures.length > 0) {
    zip.append(
      `These ${failures.length} files could not be read and were left out:\n${failures.join("\n")}\n`,
      { name: "MISSING.txt" },
    );
  }

  await zip.finalize();
}

/** The file name is the page's suggestion, so only plain characters get through. */
function zipName(value: unknown): string {
  return (
    String(value ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "photos"
  );
}
