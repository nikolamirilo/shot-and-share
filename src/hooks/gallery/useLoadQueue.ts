"use client";

import { LOAD_WAVE, WAVE_TIMEOUT_MS } from "@/constants/gallery";

import { useCallback, useEffect, useState } from "react";

import { useScreenScale } from "@/hooks/gallery/useScreenScale";
import { type MediaView } from "@/types/media";

export function useLoadQueue(items: MediaView[]) {
  const wave = LOAD_WAVE * useScreenScale();
  const [waves, setWaves] = useState(1);
  const released = waves * wave;
  const [settled, setSettled] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );

  const waiting = items
    .slice(0, released)
    .filter((item) => item.previewUrl && !settled.has(item.id)).length;

  useEffect(() => {
    if (released >= items.length) return;
    if (waiting === 0) {
      setWaves((count) => count + 1);
      return;
    }

    const timer = setTimeout(
      () => setWaves((count) => count + 1),
      WAVE_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [waiting, released, items.length]);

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
