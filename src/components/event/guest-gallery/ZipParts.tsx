"use client";

import { MdOutlineFileDownload } from "react-icons/md";

import { Button, cx } from "@/components/ui";

/** One button per ZIP, for a selection too big for one. */
export function ZipParts({
  parts,
  pending,
  onDownload,
  className,
}: {
  parts: number;
  pending: boolean;
  onDownload: (part: number) => void;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-wrap items-center gap-2", className)}>
      <p className="w-full text-[0.8125rem] text-ash">
        Split into {parts} ZIPs so each one saves quickly. Tap each one to save it.
      </p>
      {Array.from({ length: parts }, (_, part) => (
        <Button
          key={part}
          onClick={() => onDownload(part)}
          disabled={pending}
          variant="secondary"
          size="sm"
        >
          <MdOutlineFileDownload aria-hidden className="shrink-0 text-[1.25em]" />
          Part {part + 1} of {parts}
        </Button>
      ))}
    </div>
  );
}
