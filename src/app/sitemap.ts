import type { MetadataRoute } from "next";
import { publicPaths, siteOrigin } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  return origin ? publicPaths.map(path => ({url: new URL(path,origin).href})) : [];
}
