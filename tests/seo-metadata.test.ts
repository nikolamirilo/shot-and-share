import { describe, expect, it } from "vitest";

import sitemap from "@/app/sitemap";
import { UPDATED, UPDATED_ON } from "@/lib/legal/pages";
import { SITE, absoluteUrl, pageMetadata } from "@/lib/seo";

describe("page metadata", () => {
  const meta = pageMetadata({
    path: "/pricing",
    title: "Pricing",
    description: "One payment per event.",
  });

  it("points the canonical and og:url at the page itself", () => {
    expect(meta.alternates?.canonical).toBe("/pricing");
    expect(meta.openGraph).toMatchObject({ url: "/pricing" });
  });

  it("gives shares the page's own title and description", () => {
    expect(meta.openGraph).toMatchObject({
      title: `Pricing · ${SITE.name}`,
      description: "One payment per event.",
      siteName: SITE.name,
    });
    expect(meta.twitter).toMatchObject({
      title: `Pricing · ${SITE.name}`,
      description: "One payment per event.",
    });
  });

  it("keeps the site card, which a page's own openGraph would otherwise drop", () => {
    expect(meta.openGraph).toMatchObject({
      images: [expect.objectContaining({ url: "/opengraph-image" })],
    });
  });

  it("leaves the image to a route that has its own image file", () => {
    const own = pageMetadata({
      path: "/pricing",
      title: "Pricing",
      description: "d",
      hasOwnImage: true,
    });
    expect(own.openGraph).not.toHaveProperty("images");
    expect(own.twitter).not.toHaveProperty("images");
  });

  it("leaves an absolute title alone", () => {
    const home = pageMetadata({
      path: "/",
      title: "Home title",
      description: "d",
      absoluteTitle: true,
    });
    expect(home.title).toEqual({ absolute: "Home title" });
    expect(home.openGraph).toMatchObject({ title: "Home title" });
  });
});

describe("sitemap lastmod", () => {
  const entries = sitemap();
  const entry = (path: string) =>
    entries.find((item) => item.url === absoluteUrl(path));

  it("gives the legal pages their real edit date", () => {
    expect(entry("/terms")?.lastModified).toBe(UPDATED_ON);
    expect(entry("/privacy")?.lastModified).toBe(UPDATED_ON);
  });

  it("gives no date where there is no real one", () => {
    expect(entry("/")?.lastModified).toBeUndefined();
    expect(entry("/pricing")?.lastModified).toBeUndefined();
  });

  it("shows the same date on the legal pages", () => {
    expect(UPDATED).toBe("12 December 2026");
  });
});
