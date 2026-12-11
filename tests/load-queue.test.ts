import { describe, expect, it } from "vitest";

import { releaseUpTo } from "@/hooks/gallery/useLoadQueue";
import { type MediaView } from "@/types/media";

const item = (id: string, previewUrl: string | null = `/${id}.webp`) =>
  ({ id, previewUrl }) as MediaView;

const wall = (n: number) => Array.from({ length: n }, (_, i) => item(`p${i}`));

describe("releasing images to load", () => {
  it("starts only as many as are allowed at once", () => {
    const { released, loading } = releaseUpTo(wall(30), new Set(), 12);
    expect(released).toBe(12);
    expect(loading).toHaveLength(12);
  });

  it("lets the next one start as soon as any one finishes", () => {
    // The fifth finished first; the wall does not wait for the other eleven.
    const { released } = releaseUpTo(wall(30), new Set(["p4"]), 12);
    expect(released).toBe(13);
  });

  it("does not count tiles with nothing to load", () => {
    const items = [item("v", null), ...wall(20)];
    expect(releaseUpTo(items, new Set(), 12).released).toBe(13);
  });

  it("releases everything once the rest are done", () => {
    const items = wall(5);
    expect(releaseUpTo(items, new Set(), 12).released).toBe(5);
  });
});
