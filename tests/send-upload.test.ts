import { beforeEach, describe, expect, it, vi } from "vitest";

const log: string[] = [];
const posts: Array<{ url: string; body: Record<string, unknown> }> = [];
let mediaFails = false;
let thumbResolve: (() => void) | null = null;

vi.mock("@/lib/client/upload", async () => {
  const actual = await vi.importActual<typeof import("@/lib/client/upload")>(
    "@/lib/client/upload",
  );
  return {
    ...actual,
    withRetry: (task: () => Promise<unknown>) => task(),
    postJson: vi.fn(async (url: string, body: Record<string, unknown>) => {
      posts.push({ url, body });
      log.push(url.includes("presign") ? "presign" : "confirm");
      if (url.includes("presign")) {
        return {
          upload: {
            mediaId: "m1",
            source: "compressed",
            media: { url: "u", fields: { key: "full" }, fileField: "file" },
            thumb: { url: "u", fields: { key: "thumb" }, fileField: "file" },
          },
        };
      }
      return { confirmed: true };
    }),
    uploadToPresigned: vi.fn(
      async (
        target: { fields: { key: string } },
        _body: Blob,
        onProgress?: (f: number) => void,
      ) => {
        const what = target.fields.key;
        log.push(`start ${what}`);
        if (what === "thumb") {
          await new Promise<void>((resolve) => (thumbResolve = resolve));
        } else {
          await Promise.resolve();
          if (mediaFails) {
            log.push("full failed");
            throw new Error("network");
          }
        }
        onProgress?.(1);
        log.push(`end ${what}`);
      },
    ),
  };
});

const { sendUpload } = await import("@/lib/client/send-upload");
const { gate } = await import("@/lib/client/upload");

const prepared = {
  compressed: new Blob(["x".repeat(1000)]),
  thumb: new Blob(["t".repeat(100)]),
  poster: null,
  sourceWidth: 4000,
  sourceHeight: 3000,
  descriptor: {},
} as never;

const endpoints = { presign: "/presign", confirm: "/confirm" };
const file = new File(["y".repeat(4000)], "a.jpg");

beforeEach(() => {
  log.length = 0;
  posts.length = 0;
  mediaFails = false;
  thumbResolve = null;
});

// Lets the thumbnail finish once the photo has started.
function releaseThumbSoon() {
  const timer = setInterval(() => {
    if (thumbResolve) {
      thumbResolve();
      clearInterval(timer);
    }
  }, 1);
}

describe("sending one upload", () => {
  it("sends the thumbnail beside the photo, not after it", async () => {
    releaseThumbSoon();
    await sendUpload(endpoints, file, prepared);
    expect(log.indexOf("start full")).toBeLessThan(log.indexOf("end thumb"));
    expect(log.indexOf("start thumb")).toBeLessThan(log.indexOf("end full"));
    expect(posts.at(-1)!.body).toMatchObject({
      mediaUploaded: true,
      thumbUploaded: true,
      failed: false,
    });
  });

  it("asks for the upload before taking a slot, and confirms after giving it back", async () => {
    releaseThumbSoon();
    const slot = async <R,>(task: () => Promise<R>) => {
      log.push("slot taken");
      const result = await task();
      log.push("slot freed");
      return result;
    };
    await sendUpload(endpoints, file, prepared, undefined, { transfer: slot });
    expect(log[0]).toBe("presign");
    expect(log.indexOf("slot taken")).toBeGreaterThan(log.indexOf("presign"));
    expect(log.at(-1)).toBe("confirm");
    expect(log.indexOf("slot freed")).toBeLessThan(log.indexOf("confirm"));
  });

  it("waits for the thumbnail before reporting a failed photo", async () => {
    mediaFails = true;
    releaseThumbSoon();
    await expect(sendUpload(endpoints, file, prepared)).rejects.toThrow(
      "network",
    );
    expect(log.indexOf("end thumb")).toBeLessThan(log.lastIndexOf("confirm"));
    expect(posts.at(-1)!.body).toMatchObject({ failed: true });
  });

  it("never lets more uploads move bytes than the gate allows", async () => {
    const slots = gate(1);
    let moving = 0;
    let most = 0;
    const counted = <R>(task: () => Promise<R>) =>
      slots(async () => {
        moving += 1;
        most = Math.max(most, moving);
        try {
          return await task();
        } finally {
          moving -= 1;
        }
      });
    const timer = setInterval(() => thumbResolve?.(), 1);
    await Promise.all([
      sendUpload(endpoints, file, prepared, undefined, { transfer: counted }),
      sendUpload(endpoints, file, prepared, undefined, { transfer: counted }),
    ]);
    clearInterval(timer);
    expect(most).toBe(1);
  });
});
