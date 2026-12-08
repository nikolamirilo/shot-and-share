import { Readable } from "node:stream";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createStore } from "./stubs/supabase";
import { archiveKey } from "@/lib/media";
import { MAX_ARCHIVE_BUILDS } from "@/lib/tiers";

const store = createStore();

const OWNER = "00000000-1111-2222-3333-444444444444";
const EVENT_ID = "11111111-2222-3333-4444-555555555555";
const KEY = archiveKey({ ownerId: OWNER, eventId: EVENT_ID });

const BUILT_AT = "2026-08-02T10:00:00.000Z";
const EVENT = {
  id: EVENT_ID,
  owner_id: OWNER,
  name: "Romeo and Juliet",
  archive_key: null as string | null,
  archive_built_at: null as string | null,
  archive_size_bytes: null as number | null,
  archive_builds: 0,
};

// What is in the bucket.
const objects = new Set<string>();

vi.mock("@/lib/guards/host-api", () => ({
  requireOwnedEvent: vi.fn(async () => EVENT),
}));

vi.mock("@/lib/guards/rate-limit", () => ({ enforceRateLimit: vi.fn() }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => store.client,
}));

const put = vi.fn(async ({ key, body }: { key: string; body: Readable }) => {
  for await (const chunk of body) void chunk;
  objects.add(key);
});

vi.mock("@/lib/storage", () => ({
  storage: {
    head: async (key: string) => (objects.has(key) ? { size: 1234 } : null),
    presignDownload: async ({ key }: { key: string }) => `https://signed.example/${key}`,
    getStream: async () => Readable.from([Buffer.alloc(100)]),
    put,
  },
}));

const { POST } = await import("@/app/api/events/[id]/archive/route");
const { ArchivePanel } = await import("@/components/dashboard/ArchivePanel");

function addPhoto(createdAt: string) {
  const id = `00000000-0000-0000-0000-${String(store.rows("media").length).padStart(12, "0")}`;
  store.rows("media").push({
    id,
    event_id: EVENT_ID,
    status: "ready",
    source: "guest",
    review_state: "approved",
    media_key: `${OWNER}/${EVENT_ID}/photos/full/${id}.jpg`,
    created_at: createdAt,
  });
}

async function download() {
  const res = await POST(new Request("http://localhost", { method: "POST" }), {
    params: Promise.resolve({ id: EVENT_ID }),
  });
  return { status: res.status, body: await res.json() };
}

function builtOnce(builds = 1) {
  objects.add(KEY);
  Object.assign(EVENT, {
    archive_key: KEY,
    archive_built_at: BUILT_AT,
    archive_size_bytes: 1234,
    archive_builds: builds,
  });
}

beforeEach(() => {
  store.reset();
  objects.clear();
  put.mockClear();
  Object.assign(EVENT, {
    archive_key: null,
    archive_built_at: null,
    archive_size_bytes: null,
    archive_builds: 0,
  });
});

describe("Download everything", () => {
  it("builds the ZIP the first time", async () => {
    addPhoto("2026-08-01T18:00:00.000Z");
    const { body } = await download();

    expect(put).toHaveBeenCalledOnce();
    expect(body).toMatchObject({ rebuilt: true, builds: 1, url: `https://signed.example/${KEY}` });
  });

  it("hands back the stored ZIP when nothing new arrived", async () => {
    addPhoto("2026-08-01T18:00:00.000Z");
    builtOnce();
    const { body } = await download();

    expect(put).not.toHaveBeenCalled();
    expect(body).toMatchObject({ rebuilt: false, builds: 1, builtAt: BUILT_AT });
  });

  it("rebuilds when photos arrived since", async () => {
    addPhoto("2026-08-03T18:00:00.000Z");
    builtOnce();
    const { body } = await download();

    expect(put).toHaveBeenCalledOnce();
    expect(body).toMatchObject({ rebuilt: true, builds: 2 });
  });

  it("rebuilds when the bucket has expired the stored ZIP", async () => {
    addPhoto("2026-08-01T18:00:00.000Z");
    builtOnce();
    objects.delete(KEY);
    const { body } = await download();

    expect(put).toHaveBeenCalledOnce();
    expect(body).toMatchObject({ rebuilt: true });
  });

  it("hands back the last ZIP, marked stale, once the rebuilds are used up", async () => {
    addPhoto("2026-08-03T18:00:00.000Z");
    builtOnce(MAX_ARCHIVE_BUILDS);
    const { status, body } = await download();

    expect(status).toBe(200);
    expect(put).not.toHaveBeenCalled();
    expect(body).toMatchObject({ stale: true, builtAt: BUILT_AT, url: `https://signed.example/${KEY}` });
  });

  it("explains when the rebuilds are used up and the last ZIP has expired", async () => {
    addPhoto("2026-08-03T18:00:00.000Z");
    builtOnce(MAX_ARCHIVE_BUILDS);
    objects.delete(KEY);
    const { status, body } = await download();

    expect(status).toBe(429);
    expect(body.error.message).toContain("expired");
  });

  it("shows one download button and no rebuild button", () => {
    const html = renderToStaticMarkup(<ArchivePanel eventId={EVENT_ID} photoCount={3} />);

    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain("Download everything");
    expect(html).not.toContain("Rebuild with");
    expect(html).not.toContain("Build the ZIP");
  });
});
