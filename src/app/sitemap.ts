import type { MetadataRoute } from "next";

import { LEGAL_ORDER, UPDATED_ON } from "@/lib/legal/pages";
import { PUBLIC_ROUTES, absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

const LEGAL_PATHS = new Set<string>(LEGAL_ORDER.map((slug) => `/${slug}`));

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: absoluteUrl(route.path),
    // Only real edit dates: Google ignores a lastmod that is always "now".
    ...(LEGAL_PATHS.has(route.path) ? { lastModified: UPDATED_ON } : {}),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
