import { afterEach, expect, it, vi } from "vitest";
import { pageMetadata, publicPaths, siteOrigin } from "../src/lib/site";
afterEach(() => vi.unstubAllEnvs());
it("publishes page-specific canonicals and cards only for a configured origin", () => {
  vi.stubEnv("PLAYLISTIQ_SITE_URL","");
  expect(pageMetadata("/").alternates).toBeUndefined();
  vi.stubEnv("PLAYLISTIQ_SITE_URL","https://site.example");
  expect(pageMetadata("/planner").alternates?.canonical).toBe("https://site.example/planner");
  expect(pageMetadata("/compare").openGraph?.images).toEqual([expect.objectContaining({url:"https://site.example/social-card.png"})]);
  expect(publicPaths).not.toContain("/history");
  vi.stubEnv("VERCEL_ENV","preview");
  expect(pageMetadata("/").robots).toMatchObject({index:false});
});
it.each(["http://site.example","https://site.example/path","https://user@site.example","https://site.example/?q=1"])("rejects an invalid production origin", value => expect(() => siteOrigin(value)).toThrow());
