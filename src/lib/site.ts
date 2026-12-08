import type { Metadata } from "next";

export function siteOrigin(value = process.env.PLAYLISTIQ_SITE_URL) {
  if (!value?.trim()) return undefined;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
    throw new Error("PLAYLISTIQ_SITE_URL must be the production HTTPS origin.");
  return url.origin;
}

const pages = {
  "/": ["YouTube Playlist Length Calculator", "Calculate YouTube playlist duration and watch time for selected videos at your playback speeds."],
  "/planner": ["YouTube Playlist Study Planner", "Turn a playlist into daily study sessions with deadlines, breaks, practice time and progress."],
  "/compare": ["Compare YouTube Playlists", "Compare playlist duration, overlap and viewing time. Combine selections into one study schedule."],
  "/history": ["Playlist History", "Reopen saved playlists and manage local progress, favorites and backups."],
  "/collections": ["Learning Collections", "Arrange videos from multiple playlists into personal learning collections and schedule unfinished lessons."],
  "/about": ["About PlaylistIQ", "Learn how PlaylistIQ measures viewing time and helps you plan independent study."],
  "/faq": ["Playlist Calculator FAQ", "Answers about missing videos, playback speeds, breaks, progress and sharing."],
  "/privacy": ["Privacy and Terms", "See how PlaylistIQ handles playlist IDs, YouTube metadata, browser storage and optional learning tools."],
} as const;
export type SitePath = keyof typeof pages;
export const publicPaths: SitePath[] = (Object.keys(pages) as SitePath[]).filter(path => path !== "/history" && path !== "/collections");
export function pageMetadata(path: SitePath): Metadata {
  const origin = siteOrigin();
  const [name, description] = pages[path];
  const title = name + " | PlaylistIQ";
  const url = origin && new URL(path, origin).href;
  const images = origin ? [{ url: origin + "/social-card.png", width: 1200, height: 630, alt: "PlaylistIQ playlist calculator and study planner" }] : undefined;
  return { title, description, ...(url && {alternates:{canonical:url}}),
    robots: { index: Boolean(origin && process.env.VERCEL_ENV !== "preview" && publicPaths.includes(path)), follow:true },
    openGraph:{title,description,url,siteName:"PlaylistIQ",type:"website",images},
    twitter:{card:"summary_large_image",title,description,images} };
}
