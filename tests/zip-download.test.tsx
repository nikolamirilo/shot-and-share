import { Readable } from "node:stream";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createStore } from "./stubs/supabase";
import { DOWNLOAD_BATCH, ZIP_PART_BYTES } from "@/constants/gallery";
import { zipParts } from "@/hooks/gallery/useZipDownload";

const store = createStore();

const EVENT_ID = "11111111-2222-3333-4444-555555555555";
const EVENT = {
  id: EVENT_ID,
  status: "active",
  expires_at: null,
  gallery_visible: true,
};

const FILE_BYTES = 200_000;
const missing = new Set<string>();
const breaking = new Set<string>();
let open = 0;
let maxOpen = 0;

vi.mock("@/lib/guards/guest-token", () => ({
  resolveGuestToken: vi.fn(async () => ({ event: EVENT, tokenId: "t" })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => store.client,
}));

// Counts open files the way S3 counts connections: from the request until the body is read.
const getStream = vi.fn(async (key: string) => {
  if (missing.has(key)) throw new Error("NoSuchKey");
  open++;
  maxOpen = Math.max(maxOpen, open);
  let left = FILE_BYTES;
  const stream = new Readable({
    read() {
      if (breaking.has(key) && left < FILE_BYTES / 2) {
        this.destroy(new Error("connection reset"));
        return;
      }
      if (left <= 0) {
        this.push(null);
        return;
      }
      const size = Math.min(16 * 1024, left);
      left -= size;
      this.push(Buffer.alloc(size, 1));
    },
  });
  stream.once("close", () => open--);
  return stream;
});

vi.mock("@/lib/storage", () => ({ storage: { getStream } }));

const { GET, POST } = await import("@/app/api/photos/download/route");
const { FavoritesBar } = await import(
  "@/components/event/guest-gallery/FavoritesBar"
);
const { SelectionBar } = await import(
  "@/components/event/guest-gallery/SelectionBar"
);

function id(n: number): string {
  return `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
}

function addPhotos(count: number): string[] {
  const ids = Array.from({ length: count }, (_, n) => id(n));
  for (const [n, photoId] of ids.entries()) {
    store.rows("media").push({
      id: photoId,
      event_id: EVENT_ID,
      status: "ready",
      media_key: `owner/${EVENT_ID}/photos/full/${photoId}.jpg`,
      created_at: new Date(Date.UTC(2026, 7, 1, 18, 0, n)).toISOString(),
    });
  }
  return ids;
}

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/photos/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

async function linkFor(ids: string[], name = "photos-3"): Promise<string> {
  const res = await post({ token: "token", ids, name });
  expect(res.status).toBe(200);
  return (await res.json()).url;
}

/** The entry count from the ZIP's end record. */
function zipEntries(zip: Buffer): number {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(end).toBeGreaterThan(0);
  return zip.readUInt16LE(end + 10);
}

beforeEach(() => {
  store.reset();
  missing.clear();
  breaking.clear();
  getStream.mockClear();
  open = 0;
  maxOpen = 0;
  EVENT.gallery_visible = true;
});

describe("POST /api/photos/download", () => {
  it("answers with a link the browser downloads, naming only photos it found", async () => {
    const ids = addPhotos(2);
    const res = await post({
      token: "token",
      ids: [...ids, id(999)],
      name: "Photos 2!",
    });

    expect(res.status).toBe(200);
    const { url, count } = await res.json();
    const query = new URL(url, "http://localhost").searchParams;
    expect(count).toBe(2);
    expect(query.get("ids")).toBe(ids.join(","));
    expect(query.get("name")).toBe("photos-2");
  });

  it("refuses more than one ZIP's worth", async () => {
    const res = await post({ token: "token", ids: addPhotos(101) });
    expect(res.status).toBe(400);
  });

  it("refuses a private gallery before anything downloads", async () => {
    const ids = addPhotos(1);
    EVENT.gallery_visible = false;
    expect((await post({ token: "token", ids })).status).toBe(403);
  });
});

describe("GET /api/photos/download", () => {
  it("sends 60 photos with only a few files open at a time", async () => {
    const url = await linkFor(addPhotos(60));
    const res = await GET(new Request(`http://localhost${url}`));

    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="photos-3.zip"',
    );
    const zip = Buffer.from(await res.arrayBuffer());
    expect(zipEntries(zip)).toBe(60);
    // The one being written, plus the next three already opening.
    expect(maxOpen).toBeLessThanOrEqual(4);
  });

  it("lists a file it could not read instead of failing the ZIP", async () => {
    const ids = addPhotos(3);
    const url = await linkFor(ids);
    missing.add(`owner/${EVENT_ID}/photos/full/${ids[1]}.jpg`);

    const res = await GET(new Request(`http://localhost${url}`));
    const zip = Buffer.from(await res.arrayBuffer());

    expect(zipEntries(zip)).toBe(3);
    expect(zip.includes("MISSING.txt")).toBe(true);
    expect(zip.includes(ids[1])).toBe(true);
  });

  it("fails the download when a file breaks halfway, instead of hanging", async () => {
    const ids = addPhotos(3);
    const url = await linkFor(ids);
    breaking.add(`owner/${EVENT_ID}/photos/full/${ids[1]}.jpg`);

    const res = await GET(new Request(`http://localhost${url}`));
    await expect(res.arrayBuffer()).rejects.toThrow();
    // The files opened ahead close too, and must not leak into the next test's count.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(open).toBe(0);
  });

  it("stops reading storage when the guest cancels", async () => {
    const url = await linkFor(addPhotos(60));
    const res = await GET(new Request(`http://localhost${url}`));

    const reader = res.body!.getReader();
    await reader.read();
    await reader.cancel();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(open).toBe(0);
    expect(getStream.mock.calls.length).toBeLessThan(60);
  });
});

describe("download buttons", () => {
  const noop = () => {};

  it("offers one download while the favourites fit in one ZIP", () => {
    const html = renderToStaticMarkup(
      <FavoritesBar count={100} parts={1} pending={false} error={null} onDownload={noop} />,
    );
    expect(html).toContain("Download all 100");
    expect(html).not.toContain("Part 1");
  });

  it("offers a button per ZIP for a bigger selection", () => {
    const favourites = renderToStaticMarkup(
      <FavoritesBar count={250} parts={3} pending={false} error={null} onDownload={noop} />,
    );
    expect(favourites).toContain("Part 3 of 3");
    expect(favourites).not.toContain("Download all");

    const selection = renderToStaticMarkup(
      <SelectionBar
        count={101}
        parts={2}
        downloading={false}
        error={null}
        onExit={noop}
        onClear={noop}
        onDownload={noop}
      />,
    );
    expect(selection).toContain("Part 2 of 2");
    expect(selection).not.toContain("Preparing");
  });
});

describe("splitting a download into ZIPs", () => {
  const MB = 1024 * 1024;
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

  it("keeps a small selection in one ZIP", () => {
    expect(zipParts(ids(40), () => 2 * MB)).toHaveLength(1);
  });

  it("starts a new ZIP past the size limit", () => {
    const parts = zipParts(ids(100), () => 4 * MB);
    expect(parts.length).toBe(3);
    expect(parts.flat()).toEqual(ids(100));
    for (const part of parts) {
      expect(part.length * 4 * MB).toBeLessThanOrEqual(ZIP_PART_BYTES);
    }
  });

  it("never puts more than a request allows in one ZIP", () => {
    const parts = zipParts(ids(250), () => 1000);
    expect(parts.map((p) => p.length)).toEqual([
      DOWNLOAD_BATCH,
      DOWNLOAD_BATCH,
      50,
    ]);
  });

  it("gives a file bigger than the limit a ZIP of its own", () => {
    const parts = zipParts(["a", "big", "b"], (id) =>
      id === "big" ? 400 * MB : MB,
    );
    expect(parts).toEqual([["a"], ["big"], ["b"]]);
  });
});
