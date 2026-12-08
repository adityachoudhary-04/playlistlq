import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site";
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  if (!origin || process.env.VERCEL_ENV === "preview") return {rules:{userAgent:"*",disallow:"/"}};
  return {rules:{userAgent:"*",allow:"/",disallow:"/api/"},sitemap:origin+"/sitemap.xml"};
}
