import { z } from "zod";
import type { Playlist } from "../../types/playlist";
import { LookupError, upstreamError } from "./errors";
import { itemResource, metadata, normalizeItem, thumbnail, videoId, videoResource, type Item, type Video } from "./resources";

const root = "https://www.googleapis.com/youtube/v3/";
// Bound upstream work even if the provider keeps returning distinct page tokens.
const maxItemPages = 200;
const errorBody = z.object({ error: z.object({
  errors: z.array(z.object({ reason: z.string().optional() })).optional(),
  details: z.array(z.object({ reason: z.string().optional() })).optional(),
}) });
const list = <T extends z.ZodType>(resource: T) => z.object({
  items: z.array(resource).max(50).optional(),
  pageInfo: z.object({ totalResults: z.number().int().nonnegative() }).optional(),
  nextPageToken: z.string().optional(),
}).refine(page => page.items !== undefined || page.pageInfo?.totalResults === 0)
  .transform(page => ({ items: page.items ?? [], nextPageToken: page.nextPageToken }));
const playlists = list(metadata);
const entries = list(itemResource);
const videos = list(videoResource);

export async function fetchPlaylist(id: string, key: string, fetcher: typeof fetch = fetch): Promise<Playlist> {
  if (!key.trim()) throw new LookupError("credentials");
  const deadline = AbortSignal.timeout(48_000);
  const siblings = new AbortController();

  async function request<T extends z.ZodType>(endpoint: "playlists" | "playlistItems" | "videos", params: Record<string, string>, schema: T): Promise<z.infer<T>> {
    const url = new URL(endpoint, root);
    url.search = new URLSearchParams(params).toString();
    const signal = AbortSignal.any([deadline, siblings.signal, AbortSignal.timeout(8_000)]);
    let response: Response;
    let data: unknown;
    try {
      response = await fetcher(url, { headers: { "X-Goog-Api-Key": key }, signal, cache: "no-store", redirect: "error" });
      data = await response.json().catch((error: unknown) => {
        if (signal.aborted) throw error;
        return null;
      });
    } catch {
      throw new LookupError(signal.aborted ? "timeout" : "network");
    }
    if (!response.ok) {
      const parsed = errorBody.safeParse(data).data?.error;
      const reasons = [...parsed?.errors ?? [], ...parsed?.details ?? []].map(entry => entry.reason ?? "");
      throw upstreamError(response.status, reasons);
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new LookupError("upstream");
    return parsed.data;
  }

  const meta = (await request("playlists", {
    part: "snippet,contentDetails", id,
    fields: "pageInfo/totalResults,items(id,snippet(title,description,channelId,channelTitle,thumbnails),contentDetails/itemCount)",
  }, playlists)).items[0];
  if (!meta) throw new LookupError("missing");
  if (meta.id !== id) throw new LookupError("upstream");

  const items: Item[] = [];
  const seenItems = new Set<string>();
  const seenTokens = new Set<string>();
  if (meta.contentDetails.itemCount > 0) {
    let token: string | undefined;
    do {
      if (seenTokens.size >= maxItemPages) throw new LookupError("size");
      const page = await request("playlistItems", {
        playlistId: id, maxResults: "50", part: "snippet,contentDetails,status",
        fields: "pageInfo/totalResults,nextPageToken,items(id,snippet(position,title,resourceId/videoId,thumbnails),contentDetails(videoId,videoPublishedAt),status/privacyStatus)",
        ...(token ? { pageToken: token } : {}),
      }, entries);
      for (const item of page.items) {
        if (seenItems.has(item.id)) continue;
        seenItems.add(item.id);
        items.push(item);
      }
      token = page.nextPageToken;
      if (token && seenTokens.has(token)) throw new LookupError("upstream");
      if (token) seenTokens.add(token);
    } while (token);
  }

  const uniqueIds = [...new Set(items.map(videoId).filter((value): value is string => !!value))];
  const details = new Map<string, Video>();
  const batches: string[][] = [];
  for (let i = 0; i < uniqueIds.length; i += 50) batches.push(uniqueIds.slice(i, i + 50));
  // Limit simultaneous requests so one large playlist cannot monopolize the upstream service.
  for (let i = 0; i < batches.length; i += 3) {
    const pages = await Promise.all(batches.slice(i, i + 3).map(batch => request("videos", {
      id: batch.join(","), part: "snippet,contentDetails,statistics,status",
      fields: "pageInfo/totalResults,items(id,snippet(title,thumbnails,publishedAt,liveBroadcastContent),contentDetails/duration,statistics/viewCount,status(privacyStatus,uploadStatus))",
    }, videos))).catch((error: unknown) => {
      siblings.abort();
      throw error;
    });
    for (const page of pages) for (const video of page.items) details.set(video.id, video);
  }
  return {
    source: "youtube", id: meta.id, title: meta.snippet.title, description: meta.snippet.description,
    thumbnail: thumbnail(meta.snippet.thumbnails), channelId: meta.snippet.channelId, creator: meta.snippet.channelTitle,
    totalVideoCount: meta.contentDetails.itemCount,
    videos: items.sort((a, b) => a.snippet.position - b.snippet.position).map(item => normalizeItem(item, details)),
  };
}
