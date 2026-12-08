"use client";

import { MdOutlineFileDownload } from "react-icons/md";

import { ZipParts } from "@/components/event/guest-gallery/ZipParts";
import { Button } from "@/components/ui";
import { zipPartCount } from "@/hooks/gallery/useZipDownload";

export function FavoritesBar({
  count,
  pending,
  error,
  onDownload,
}: {
  count: number;
  pending: boolean;
  error: string | null;
  onDownload: (part: number) => void;
}) {
  const parts = zipPartCount(count);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-[0.9375rem] text-ash">
        Saved on this phone only. Tap the heart on a photo to add or remove it.
      </p>
      {parts > 1 ? (
        <ZipParts parts={parts} pending={pending} onDownload={onDownload} />
      ) : (
        <Button onClick={() => onDownload(0)} disabled={pending} size="sm">
          <MdOutlineFileDownload aria-hidden className="shrink-0 text-[1.25em]" />
          {pending
            ? "Preparing…"
            : `Download ${count === 1 ? "favourite" : `all ${count}`}`}
        </Button>
      )}
      {error && (
        <p className="w-full text-[0.8125rem] text-claret">{error}</p>
      )}
    </div>
  );
}
