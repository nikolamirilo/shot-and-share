import { describe, expect, it } from "vitest";

import {
  FULL_BYTES_PER_MP,
  FULL_QUALITY,
  THUMB_BYTES_PER_MP,
  THUMB_QUALITY,
  THUMB_IMAGE_FORMATS,
  THUMB_MIN_BYTES,
  imageFormatFromMime,
  isUniversallyViewable,
  megapixels,
  nextQuality,
  normaliseMime,
  sizeBudget,
} from "@/lib/media/formats";
import { mediaBytes, mediaKeys } from "@/lib/media";

describe("format identification", () => {
  it("ignores parameters and case", () => {
    expect(normaliseMime("IMAGE/JPEG; charset=binary")).toBe("image/jpeg");
    expect(imageFormatFromMime("Image/WebP")).toBe("webp");
  });
});

describe("universal viewability", () => {
  it("knows HEIC is the one that strands people", () => {
    expect(isUniversallyViewable("heic")).toBe(false);
    expect(isUniversallyViewable("jpeg")).toBe(true);
    expect(isUniversallyViewable("png")).toBe(true);
    expect(isUniversallyViewable("webp")).toBe(true);
  });

  it("only ever stores formats that open everywhere", () => {
    for (const format of THUMB_IMAGE_FORMATS) {
      expect(isUniversallyViewable(format)).toBe(true);
    }
  });
});

describe("size budgeting", () => {
  it("scales the budget with the pixel count", () => {
    expect(megapixels(4000, 3000)).toBeCloseTo(12);
    const small = sizeBudget(1000, 1000, 260_000);
    const large = sizeBudget(4000, 3000, 260_000);
    expect(large).toBeGreaterThan(small * 10);
  });

  it("lets the caller lower the floor for a thumbnail", () => {
    expect(sizeBudget(50, 50, THUMB_BYTES_PER_MP)).toBe(30_000);
    expect(sizeBudget(50, 50, THUMB_BYTES_PER_MP, THUMB_MIN_BYTES)).toBe(6_000);
  });

  it("budgets a full-size photo close to the HEIC it replaces", () => {
    const budget = sizeBudget(4032, 3024, FULL_BYTES_PER_MP);
    expect(budget).toBeGreaterThan(1_600_000);
    expect(budget).toBeLessThan(2_300_000);
  });
});

describe("object bookkeeping", () => {
  const photo = {
    media_key: "o/e/full/m.jpg",
    thumb_key: "o/e/thumb/m.webp",
    size_bytes: 1_950_000,
    thumb_size_bytes: 25_000,
  };

  const video = {
    media_key: "o/e/full/m.mp4",
    poster_key: "o/e/m-poster.webp",
    size_bytes: 4_000_000,
    poster_size_bytes: 40_000,
  };

  it("enumerates every object a row owns", () => {
    expect(mediaKeys(photo)).toEqual(["o/e/full/m.jpg", "o/e/thumb/m.webp"]);
    expect(mediaKeys(video)).toEqual(["o/e/full/m.mp4", "o/e/m-poster.webp"]);
  });

  it("copes with a row written before thumbnails existed", () => {
    expect(mediaKeys({ media_key: "o/e/m.webp" })).toEqual(["o/e/m.webp"]);
    expect(mediaBytes({ size_bytes: 100 })).toBe(100);
  });

  it("charges the event for every object, not just the photo", () => {
    expect(mediaBytes(photo)).toBe(1_975_000);
    expect(mediaBytes(video)).toBe(4_040_000);
  });
});

describe("nextQuality", () => {
  it("stops when the size fits and is not wastefully small", () => {
    expect(nextQuality(0.82, 90_000, 100_000, FULL_QUALITY)).toBeNull();
  });

  it("jumps straight to the quality that fits", () => {
    // 50% over budget: ln(1.5 / 0.9) / 3.9 is about 0.13 lower.
    expect(nextQuality(0.82, 150_000, 100_000, FULL_QUALITY)).toBe(0.69);
  });

  it("never goes below the floor, and stops once at it", () => {
    expect(nextQuality(0.82, 1_000_000, 100_000, FULL_QUALITY)).toBe(
      FULL_QUALITY.min,
    );
    expect(
      nextQuality(FULL_QUALITY.min, 400_000, 100_000, FULL_QUALITY),
    ).toBeNull();
  });

  it("lets thumbnails go lower than full photos", () => {
    expect(nextQuality(0.7, 300_000, 100_000, THUMB_QUALITY)).toBeLessThan(
      FULL_QUALITY.min,
    );
  });

  it("raises a much too small result", () => {
    expect(nextQuality(0.82, 30_000, 100_000, FULL_QUALITY)).toBe(0.9);
  });

  it("uses the slope it measured between two tries", () => {
    const guessed = nextQuality(0.6, 120_000, 100_000, THUMB_QUALITY)!;
    const measured = nextQuality(0.6, 120_000, 100_000, THUMB_QUALITY, {
      quality: 0.7,
      size: 132_000,
    })!;
    // Size barely moved, so it has to go much lower than the default guess.
    expect(measured).toBeLessThan(guessed);
  });
});
