"use client";

import { useCallback, useRef, useState } from "react";

import {
  DOWNLOAD_BATCH,
  ZIP_PART_BYTES,
  ZIP_UNKNOWN_ITEM_BYTES,
} from "@/constants/gallery";

/** Splits a selection into ZIPs by size and count, keeping its order. */
export function zipParts(
  ids: string[],
  sizeOf: (id: string) => number | undefined,
): string[][] {
  const parts: string[][] = [];
  let current: string[] = [];
  let bytes = 0;

  for (const id of ids) {
    const size = sizeOf(id) ?? ZIP_UNKNOWN_ITEM_BYTES;
    const full =
      current.length >= DOWNLOAD_BATCH ||
      (current.length > 0 && bytes + size > ZIP_PART_BYTES);
    if (full) {
      parts.push(current);
      current = [];
      bytes = 0;
    }
    current.push(id);
    bytes += size;
  }
  if (current.length > 0) parts.push(current);
  return parts;
}

export function useZipDownload(token: string) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Saves one of `parts`. A bigger selection is saved a part at a time, each
   * on its own tap: browsers block or question downloads a page starts by itself.
   */
  const save = useCallback(
    async (parts: string[][], name: string, part = 0) => {
      const slice = parts[part] ?? [];
      if (slice.length === 0) return;

      setPending(true);
      setError(null);
      try {
        const res = await fetch("/api/photos/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            ids: slice,
            name:
              parts.length > 1
                ? `${name}-${part + 1}-of-${parts.length}`
                : name,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || typeof data?.url !== "string") {
          throw new Error(data?.error?.message ?? "Could not prepare the download.");
        }
        // The browser saves it straight to disk, with its own progress.
        const link = linkRef.current;
        if (link) {
          link.href = data.url;
          link.download = "";
          link.click();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not download.");
        console.error(err);
      } finally {
        setPending(false);
      }
    },
    [token],
  );

  const clearError = useCallback(() => setError(null), []);

  return { linkRef, pending, error, save, clearError };
}
