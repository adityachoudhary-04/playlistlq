import type { Lesson } from "../types/playlist";
import { knownDuration } from "./duration";

export type VideoSort = "original" | "duration-asc" | "duration-desc" | "date-desc" | "date-asc" | "views-desc" | "views-asc";
export type DurationFilter = "all" | "short" | "medium" | "long" | "unknown";

function publicationTime(date?: string | null) {
  const time = Date.parse(date ?? "");
  return Number.isFinite(time) ? time : null;
}

export function indexVideos(videos: readonly Lesson[]) {
  return videos.map((video, index) => ({
    video,
    index,
    position: video.position ?? index + 1,
    title: video.title.toLowerCase(),
    seconds: knownDuration(video.durationSeconds),
    date: publicationTime(video.publishedAt),
    views: video.viewCount && /^\d+$/.test(video.viewCount) ? BigInt(video.viewCount) : null,
  }));
}

export type IndexedVideo = ReturnType<typeof indexVideos>[number];

export function selectAll(videos: readonly IndexedVideo[]) {
  return new Set(videos.map(({ video }) => video.id));
}

export function toggleVideo(selected: ReadonlySet<string>, id: string) {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function selectRange(videos: readonly IndexedVideo[], start: number, end: number, maxPosition: number): Set<string> | null {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start || end > maxPosition) return null;
  return new Set(videos.filter(row => row.position >= start && row.position <= end).map(row => row.video.id));
}

const matchesDuration: Record<DurationFilter, (value: number | null) => boolean> = {
  all: () => true,
  short: value => value !== null && value < 600,
  medium: value => value !== null && value >= 600 && value <= 1800,
  long: value => value !== null && value > 1800,
  unknown: value => value === null,
};

function compare(a: number | bigint | null, b: number | bigint | null, ascending: boolean) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a < b ? -1 : 1) * (ascending ? 1 : -1);
}

export function visibleVideos(videos: readonly IndexedVideo[], query: string, filter: DurationFilter, sort: VideoSort) {
  const title = query.trim().toLowerCase();
  const matches = videos.filter(row => row.title.includes(title) && matchesDuration[filter](row.seconds));
  if (sort === "original") return matches;

  const field = sort.startsWith("duration") ? "seconds" : sort.startsWith("date") ? "date" : "views";
  return matches.sort((a, b) => compare(a[field], b[field], sort.endsWith("asc")) || a.index - b.index);
}
