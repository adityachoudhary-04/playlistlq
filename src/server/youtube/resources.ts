import { z } from "zod";
import type { Availability, Lesson } from "../../types/playlist";
import { parseIsoDuration } from "../../lib/iso-duration";
import { identifier, itemId } from "../../lib/item-id";

const thumbs = z.record(z.string(), z.object({ url: z.string() })).optional();
export const metadata = z.object({
  id: z.string(),
  snippet: z.object({ title: z.string(), channelId: z.string(), channelTitle: z.string(), description: z.string().default(""), thumbnails: thumbs }),
  contentDetails: z.object({ itemCount: z.number().int().nonnegative() }),
});
export const itemResource = z.object({
  id: itemId,
  snippet: z.object({
    title: z.string().optional(), position: z.number().int().nonnegative(),
    resourceId: z.object({ videoId: identifier.optional().catch(undefined) }).optional(), thumbnails: thumbs,
  }),
  contentDetails: z.object({ videoId: identifier.optional().catch(undefined), videoPublishedAt: z.string().optional() }).optional(),
  status: z.object({ privacyStatus: z.string().optional() }).optional(),
});
export const videoResource = z.object({
  id: z.string(),
  snippet: z.object({ title: z.string(), publishedAt: z.string().optional(), liveBroadcastContent: z.string().optional(), thumbnails: thumbs }),
  contentDetails: z.object({ duration: z.string().optional() }).optional(),
  statistics: z.object({ viewCount: z.string().regex(/^\d+$/).optional() }).optional(),
  status: z.object({ privacyStatus: z.string().optional(), uploadStatus: z.string().optional() }).optional(),
});

export type Item = z.infer<typeof itemResource>;
export type Video = z.infer<typeof videoResource>;

export function thumbnail(images: z.infer<typeof thumbs>) {
  for (const size of ["medium", "high", "standard", "default", "maxres"]) {
    const value = images?.[size]?.url;
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
          (url.hostname.endsWith(".ytimg.com") || url.hostname === "img.youtube.com" ||
          url.hostname.endsWith(".googleusercontent.com") || url.hostname.endsWith(".ggpht.com"))) return url.href;
    } catch { /* Fall back to the next available size. */ }
  }
  return null;
}

export function videoId(item: Item) {
  return item.contentDetails?.videoId ?? item.snippet.resourceId?.videoId ?? null;
}
function visibility(item: Item, video: Video | undefined, seconds: number | null): Availability {
  if (video?.status?.uploadStatus === "deleted" || (!video && item.snippet.title === "Deleted video")) return "deleted";
  if (item.status?.privacyStatus === "private" || video?.status?.privacyStatus === "private" || (!video && item.snippet.title === "Private video")) return "private";
  if (!video || ["failed", "rejected"].includes(video.status?.uploadStatus ?? "")) return "unavailable";
  if (video.snippet.liveBroadcastContent === "live") return "live";
  if (video.snippet.liveBroadcastContent === "upcoming") return "upcoming";
  return seconds === null || video.status?.uploadStatus === "uploaded" ? "unknown-duration" : "available";
}

export function normalizeItem(item: Item, details: Map<string, Video>): Lesson {
  const id = videoId(item);
  const video = id ? details.get(id) : undefined;
  const seconds = parseIsoDuration(video?.contentDetails?.duration);
  const availability = visibility(item, video, seconds);
  return {
    id: item.id, position: item.snippet.position + 1, videoId: id, availability,
    title: video?.snippet.title ?? item.snippet.title ?? "Unavailable video",
    thumbnail: thumbnail(video?.snippet.thumbnails) ?? thumbnail(item.snippet.thumbnails),
    publishedAt: video?.snippet.publishedAt ?? item.contentDetails?.videoPublishedAt ?? null,
    viewCount: video?.statistics?.viewCount ?? null,
    durationSeconds: availability === "available" ? seconds : null,
  };
}
