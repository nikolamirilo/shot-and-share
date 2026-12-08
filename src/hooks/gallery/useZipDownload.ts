"use client";

import { DOWNLOAD_BATCH } from "@/constants/gallery";

import { useCallback, useRef, useState } from "react";

/** How many ZIPs a selection of this size comes in. */
export function zipPartCount(count: number): number {
  return Math.ceil(count / DOWNLOAD_BATCH);
}

export function useZipDownload(token: string) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Saves one ZIP's worth of `ids`. A bigger selection is saved a part at a time, each
   * on its own tap: browsers block or question downloads a page starts by itself.
   */
  const save = useCallback(
    async (ids: string[], name: string, part = 0) => {
      const parts = zipPartCount(ids.length);
      const slice = ids.slice(part * DOWNLOAD_BATCH, (part + 1) * DOWNLOAD_BATCH);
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
            name: parts > 1 ? `${name}-${part + 1}-of-${parts}` : name,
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
