"use client";

import { useEffect, useState } from "react";

import { GuestGallery } from "@/components/event/guest-gallery/GuestGallery";
import { cx } from "@/components/ui";
import { Uploader } from "@/components/upload/Uploader";
import type { UploadVariant } from "@/lib/appearance/variants";
import { markOpened } from "@/lib/client/upload";
import { type GalleryLayout } from "@/constants/gallery";
import { type InitialWall } from "@/hooks/gallery/useGalleryWall";

/** Lines up with the cover title. */
const COLUMN = "mx-auto max-w-3xl px-4 sm:px-5";

export function GuestExperience({
  token,
  eventId,
  galleryVisible,
  galleryLayout,
  uploadVariant,
  allowVideo,
  maxFileBytes,
  remainingBytes,
  initialGallery = null,
}: {
  token: string;
  eventId: string;
  galleryVisible: boolean;
  galleryLayout: GalleryLayout;
  uploadVariant: UploadVariant;
  allowVideo: boolean;
  maxFileBytes: number;
  remainingBytes: number;
  initialGallery?: InitialWall | null;
}) {
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!markOpened(eventId)) return;
    fetch("/api/guest/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      keepalive: true,
    }).catch(() => {});
  }, [eventId, token]);

  return (
    <>
      <div className={COLUMN}>
        <Uploader
          token={token}
          variant={uploadVariant}
          allowVideo={allowVideo}
          maxFileBytes={maxFileBytes}
          remainingBytes={remainingBytes}
          onUploaded={() => setRefreshKey((k) => k + 1)}
        />
      </div>
      {galleryVisible && (
        <GuestGallery
          token={token}
          refreshKey={refreshKey}
          layout={galleryLayout}
          initial={initialGallery}
          className={cx(COLUMN, "lg:max-w-[120rem] lg:px-8")}
        />
      )}
    </>
  );
}
