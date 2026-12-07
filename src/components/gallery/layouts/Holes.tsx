"use client";

import { Skeleton, counting } from "@/components/gallery/Skeleton";
import { Tile, type TileTurn } from "@/components/gallery/Tile";
import { cx } from "@/components/ui";
import { holeSize } from "@/utils/gallery";
import { type MediaView } from "@/types/media";

export function HolesLayout({
  items,
  turn,
  pending,
  wide,
  className,
}: {
  items: MediaView[];
  turn: (item: MediaView, index: number) => TileTurn;
  pending: number;
  wide: boolean;
  className?: string;
}) {
  return (
    <ul
      className={cx(
        "hole-wall flex flex-wrap items-center gap-2.5 sm:gap-3",
        wide && "lg:gap-4 lg:[--hole-scale:1.25] 2xl:[--hole-scale:1.5]",
        className,
      )}
    >
      {items.map((item, index) => (
        <li key={item.id}>
          <Tile
            {...turn(item, index)}
            shape="hole"
            style={{ width: scaled(index), height: scaled(index) }}
            // Largest hole in the sequence is 188px; doubled for retina.
            sizes="384px"
          />
        </li>
      ))}
      {counting(pending).map((i) => (
        <li key={`pending-${i}`}>
          <Skeleton
            shape="hole"
            style={{
              width: scaled(items.length + i),
              height: scaled(items.length + i),
            }}
          />
        </li>
      ))}
    </ul>
  );
}

function scaled(index: number): string {
  return `calc(${holeSize(index)}px * var(--hole-scale, 1))`;
}
