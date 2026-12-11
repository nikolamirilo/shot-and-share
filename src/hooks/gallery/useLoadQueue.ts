"use client";

import { LOAD_AT_ONCE, LOAD_STALL_MS } from "@/constants/gallery";

import { useCallback, useEffect, useState } from "react";

import { useScreenScale } from "@/hooks/gallery/useScreenScale";
import { type MediaView } from "@/types/media";

/** Index of the first image held back, and the ids loading before it. */
export function releaseUpTo(
  items: MediaView[],
  settled: ReadonlySet<string>,
  limit: number,
): { released: number; loading: string[] } {
  const loading: string[] = [];
  for (const [index, item] of items.entries()) {
    if (!item.previewUrl || settled.has(item.id)) continue;
    if (loading.length === limit) return { released: index, loading };
    loading.push(item.id);
  }
  return { released: items.length, loading };
}

export function useLoadQueue(items: MediaView[]) {
  const limit = LOAD_AT_ONCE * useScreenScale();
  const [settled, setSettled] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );

  const { released, loading } = releaseUpTo(items, settled, limit);
  const stuck = released < items.length ? loading.join(",") : "";

  // A stalled image must not hold the wall: after a quiet spell, stop waiting on it.
  useEffect(() => {
    if (!stuck) return;
    const timer = setTimeout(() => {
      setSettled((prev) => new Set([...prev, ...stuck.split(",")]));
    }, LOAD_STALL_MS);
    return () => clearTimeout(timer);
  }, [stuck]);

  const settle = useCallback((id: string) => {
    setSettled((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  return { held: (index: number) => index >= released, settle };
}
