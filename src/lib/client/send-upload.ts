"use client";

import type { Prepared } from "@/lib/client/prepare";
import {
  UploadError,
  postJson,
  uploadToPresigned,
  withRetry,
} from "@/lib/client/upload";
import type { PresignedUpload } from "@/lib/storage/types";

interface PresignResponse {
  upload: {
    mediaId: string;
    source: "file" | "compressed";
    media: PresignedUpload;
    thumb?: PresignedUpload | null;
    poster?: PresignedUpload | null;
  };
}

export interface UploadEndpoints {
  presign: string;
  confirm: string;
  identity?: Record<string, unknown>;
}

export interface SendResult<T> {
  mediaId: string;
  confirmation: T;
}

export interface SendOptions {
  /** Holds an upload slot only while bytes move. */
  transfer?: <R>(task: () => Promise<R>) => Promise<R>;
}

// Presigned URLs last 15 minutes; ask again if the wait for a slot ate most of that.
const PRESIGN_FRESH_MS = 10 * 60 * 1000;

export async function sendUpload<T extends { confirmed: boolean }>(
  endpoints: UploadEndpoints,
  file: File,
  prepared: Prepared,
  onProgress?: (fraction: number) => void,
  options: SendOptions = {},
): Promise<SendResult<T>> {
  const identity = endpoints.identity ?? {};
  const transfer = options.transfer ?? ((task) => task());

  const presign = async () => ({
    at: Date.now(),
    ...(await withRetry(() =>
      postJson<PresignResponse>(endpoints.presign, {
        ...identity,
        file: prepared.descriptor,
      }),
    )),
  });

  const confirmFor = (mediaId: string) => (fields: Record<string, unknown>) =>
    postJson<T>(endpoints.confirm, {
      ...identity,
      mediaId,
      width: prepared.sourceWidth,
      height: prepared.sourceHeight,
      ...fields,
    });

  const giveBack = (mediaId: string, reason: string) =>
    confirmFor(mediaId)({
      mediaUploaded: false,
      thumbUploaded: false,
      posterUploaded: false,
      failed: true,
      reason: reason.slice(0, 300),
    }).catch(() => {});

  // Asked for before the slot frees up, so the slot is never idle on a round trip.
  let signed = await presign();
  let upload = signed.upload;

  const sent = await transfer(async () => {
    if (Date.now() - signed.at > PRESIGN_FRESH_MS) {
      await giveBack(upload.mediaId, "presign went stale while queued");
      signed = await presign();
      upload = signed.upload;
    }
    return sendBytes(upload, file, prepared, onProgress).catch(async (e) => {
      await giveBack(
        upload.mediaId,
        e instanceof Error ? e.message : String(e),
      );
      throw e;
    });
  });

  const confirmation = await withRetry(() =>
    confirmFor(upload.mediaId)({ mediaUploaded: true, ...sent, failed: false }),
  );

  if (!confirmation.confirmed) {
    throw new UploadError("The host's gallery would not accept it.");
  }

  return { mediaId: upload.mediaId, confirmation };
}

async function sendBytes(
  upload: PresignResponse["upload"],
  file: File,
  prepared: Prepared,
  onProgress?: (fraction: number) => void,
): Promise<{ thumbUploaded: boolean; posterUploaded: boolean }> {
  const body =
    upload.source === "compressed" && prepared.compressed
      ? prepared.compressed
      : file;

  const thumb = upload.thumb && prepared.thumb ? prepared.thumb : null;
  const poster = upload.poster && prepared.poster ? prepared.poster : null;
  const totalBytes = Math.max(
    1,
    body.size + (thumb?.size ?? 0) + (poster?.size ?? 0),
  );

  // Each part reports its own bytes; progress is their sum and never goes back.
  const loaded = [0, 0, 0];
  let peak = 0;
  const report = (part: number, bytes: number) => {
    loaded[part] = bytes;
    if (!onProgress) return;
    const sum = loaded[0] + loaded[1] + loaded[2];
    peak = Math.max(peak, Math.min(1, sum / totalBytes));
    onProgress(peak);
  };

  const extra = (
    part: number,
    target: PresignedUpload | null | undefined,
    blob: Blob | null,
    what: string,
  ): Promise<boolean> => {
    if (!target || !blob) return Promise.resolve(false);
    return uploadToPresigned(target, blob, (f) => report(part, f * blob.size))
      .then(() => true)
      .catch((e) => {
        console.error(`[upload] ${what} failed, keeping the original`, e);
        return false;
      })
      .finally(() => report(part, blob.size));
  };

  // The small copies go up beside the photo instead of after it.
  const thumbDone = extra(1, upload.thumb, thumb, "thumbnail");
  const posterDone = extra(2, upload.poster, poster, "poster");

  try {
    await withRetry(() =>
      uploadToPresigned(upload.media, body, (f) => report(0, f * body.size)),
    );
  } catch (e) {
    // Let the small copies settle, so the cleanup that follows finds them.
    await Promise.allSettled([thumbDone, posterDone]);
    throw e;
  }
  report(0, body.size);

  return {
    thumbUploaded: await thumbDone,
    posterUploaded: await posterDone,
  };
}
