import type { Lesson, Playlist } from "../types/playlist";
import { adjustedDuration, effectiveSpeed, knownDuration, playlistStats } from "./duration";
import { indexVideos, type IndexedVideo } from "./video-selection";
import { dateLabel, ordinal, scheduleStudy, type PlanSettings, type StudyDay } from "./study-plan";
import type { SavedPlaylist } from "./progress-store";

const durationBands = [
  { label: "Under 10 min", ceiling: 600 },
  { label: "10–<30 min", ceiling: 1800 },
  { label: "30–<60 min", ceiling: 3600 },
  { label: "60 min or more", ceiling: Infinity },
];

export function playlistMetadata(rows: readonly IndexedVideo[]) {
  const bands = durationBands.map(({ label }) => ({ label, count: 0 }));
  const years = new Map<string, number>();
  const views = new Map<string, { video: Lesson; views: bigint; position: number }>();
  let shortest: IndexedVideo | undefined;
  let longest: IndexedVideo | undefined;
  let firstDate: number | null = null;
  let lastDate: number | null = null;
  let dated = 0;
  let available = 0;
  for (const row of rows) {
    const { video, seconds, date, views: count } = row;
    if (!video.availability || video.availability === "available" || video.availability === "unknown-duration") available++;
    if (seconds !== null) {
      const band = durationBands.findIndex(({ ceiling }) => seconds < ceiling);
      bands[band].count++;
      if (!shortest || seconds < shortest.seconds!) shortest = row;
      if (!longest || seconds > longest.seconds!) longest = row;
    }
    if (date !== null) {
      const year = String(new Date(date).getUTCFullYear());
      years.set(year, (years.get(year) ?? 0) + 1);
      dated++;
      firstDate = firstDate === null ? date : Math.min(firstDate, date);
      lastDate = lastDate === null ? date : Math.max(lastDate, date);
    }
    const key = video.videoId ? `video:${video.videoId}` : `item:${video.id}`;
    const previous = views.get(key);
    if (count !== null && (!previous || count > previous.views)) views.set(key, { video, views: count, position: row.position });
  }
  const ranked = [...views.values()].sort((a, b) => a.views === b.views ? a.position - b.position : a.views > b.views ? -1 : 1);
  const totalViews = ranked.reduce((total, entry) => total + entry.views, BigInt(0));
  return {
    available, bands, dated, firstDate, lastDate, shortest, longest,
    years: [...years].sort(([a], [b]) => Number(a) - Number(b)).map(([label, count]) => ({ label, count })),
    ranked: ranked.slice(0, 10), viewsKnown: ranked.length, totalViews,
    averageViews: ranked.length ? (totalViews + BigInt(Math.floor(ranked.length / 2))) / BigInt(ranked.length) : null,
  };
}

export function cumulativeSeries(rows: readonly IndexedVideo[], adjusted: ReadonlyMap<string, number>) {
  const points: { label: string; position: number; original: number; adjusted: number }[] = [];
  let original = 0;
  for (const row of rows) {
    const adjustedTotal = adjusted.get(row.video.id);
    if (row.seconds === null || adjustedTotal === undefined) continue;
    original += row.seconds;
    points.push({ label: String(row.position), position: row.position, original, adjusted: adjustedTotal });
  }
  if (points.length <= 120) return points;
  return Array.from({ length: 120 }, (_, index) => points[Math.floor(index * (points.length - 1) / 119)]);
}

export function activitySeries(activity: SavedPlaylist["activity"], today: string) {
  const last = ordinal(today);
  if (last === null) return [];
  const days = Array.from({ length: 30 }, (_, index) => dateLabel(last - 29 + index));
  if (!days.some(date => activity[date]?.seconds || activity[date]?.videos || activity[date]?.target)) return [];
  return days.map(label => ({ label, seconds: activity[label]?.seconds ?? 0,
    videos: activity[label]?.videos ?? 0, target: activity[label]?.target ? "Complete" : "—" }));
}

export function workloadSeries(days: readonly StudyDay[]) {
  return days.map(day => ({ label: day.date, watching: day.watch, learning: day.notes + day.practice + day.revision, breaks: day.breaks }));
}

export type PlaylistSelection = {
  playlist: Playlist;
  videos: readonly Lesson[];
  overrides: ReadonlyMap<string, number>;
};

export function selectPlaylist(playlist: Playlist, record?: Pick<SavedPlaylist,"selected" | "overrides"> | SavedPlaylist): PlaylistSelection {
  const selected = record?.selected ? new Set(record.selected) : null;
  return {
    playlist,
    videos: selected ? playlist.videos.filter(video => selected.has(video.id)) : playlist.videos,
    overrides: new Map(Object.entries(record?.overrides ?? {})),
  };
}

export function comparePlaylist(source: PlaylistSelection, speed: number, settings: PlanSettings | null) {
  const { playlist, videos, overrides } = source;
  const stats = playlistStats({ ...playlist, videos }, speed, undefined, overrides);
  const metadata = playlistMetadata(indexVideos(videos));
  let studyDays: number | null = null;
  if (settings && stats.count && !stats.excluded) {
    try { studyDays = scheduleStudy(videos, speed, overrides, { ...settings, mode: "daily" }).days.length; }
    catch { /* Planner constraints can prevent an estimate. */ }
  }
  return { stats, metadata, studyDays };
}

export function findSharedVideos(sources: readonly PlaylistSelection[]) {
  const groups = new Map<string, { videoId: string; title: string; occurrences: Map<string, number> }>();
  for (const { playlist, videos } of sources) {
    for (const video of videos) {
      if (!video.videoId) continue;
      let group = groups.get(video.videoId);
      if (!group) {
        group = { videoId: video.videoId, title: video.title, occurrences: new Map() };
        groups.set(video.videoId, group);
      }
      group.occurrences.set(playlist.id, (group.occurrences.get(playlist.id) ?? 0) + 1);
    }
  }
  return [...groups.values()].filter(group => group.occurrences.size > 1);
}

export function combinePlaylists(sources: readonly PlaylistSelection[], speed: number, includeDuplicates: boolean) {
  const firstPlaylist = new Map<string, string>();
  const videos: Lesson[] = [];
  const overrides = new Map<string, number>();
  let total = 0;
  let adjusted = 0;
  let known = 0;
  let removed = 0;
  for (const source of sources) {
    const { playlist } = source;
    for (const video of source.videos) {
      if (video.videoId) {
        const first = firstPlaylist.get(video.videoId);
        if (!includeDuplicates && first && first !== playlist.id) { removed++; continue; }
        if (!first) firstPlaylist.set(video.videoId, playlist.id);
      }
      const id = `${playlist.id}:${video.id}`;
      const override = source.overrides.get(video.id);
      if (override !== undefined) overrides.set(id, override);
      videos.push({ ...video, id, title: `${video.title} (${playlist.title})`, position: videos.length + 1 });
      const seconds = knownDuration(video.durationSeconds);
      if (seconds === null) continue;
      total += seconds;
      adjusted += adjustedDuration(seconds, effectiveSpeed(speed, override));
      known++;
    }
  }
  return { videos, overrides, total, adjusted, saved: total - adjusted, known, removed };
}
