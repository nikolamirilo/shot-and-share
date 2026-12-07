"use client";

import { useSyncExternalStore } from "react";

import { SCREEN_SCALES } from "@/constants/gallery";

/** 1 on a phone or tablet, 2 on a laptop, 3 on a desktop. */
export function screenScale(): number {
  if (typeof window === "undefined") return 1;
  const hit = SCREEN_SCALES.find((step) => window.matchMedia(step.query).matches);
  return hit?.scale ?? 1;
}

function subscribe(onChange: () => void) {
  const lists = SCREEN_SCALES.map((step) => window.matchMedia(step.query));
  lists.forEach((list) => list.addEventListener("change", onChange));
  return () => lists.forEach((list) => list.removeEventListener("change", onChange));
}

export function useScreenScale(): number {
  return useSyncExternalStore(subscribe, screenScale, () => 1);
}
