import type { Lesson } from "../types/playlist";
import { adjustedDuration, effectiveSpeed, knownDuration } from "./duration";
import { dateLabel, ordinal } from "./study-plan";
import type { SavedPlaylist, WatchProgress } from "./progress-store";

export function savedSeconds(video: Lesson, progress?: WatchProgress) {
  const duration = knownDuration(video.durationSeconds);
  if (duration === null) return 0;
  return progress?.done ? duration : Math.min(duration, progress?.seconds ?? 0);
}

export function summarizeProgress(videos: readonly Lesson[], progress: SavedPlaylist["progress"], speed: number, overrides: ReadonlyMap<string, number>) {
  let completed = 0, watched = 0, remaining = 0, adjusted = 0, unknown = 0;
  for (const video of videos) {
    const entry = progress[video.id];
    const length = knownDuration(video.durationSeconds);
    if (entry?.done) completed++;
    if (length === null) {
      if (!entry?.done) unknown++;
      continue;
    }
    const elapsed = savedSeconds(video, entry);
    watched += elapsed;
    remaining += length - elapsed;
    adjusted += adjustedDuration(length - elapsed, effectiveSpeed(speed, overrides.get(video.id)));
  }
  return { completed, watched, remaining, adjusted, unknown, left: videos.length - completed,
    byCount: videos.length ? 100 * completed / videos.length : null,
    byTime: watched + remaining ? 100 * watched / (watched + remaining) : null };
}

export function updateProgress(record: SavedPlaylist, videos: readonly Lesson[], action: "watch" | "unwatch" | "partial", date: string, position = 0): SavedPlaylist {
  const progress = { ...record.progress };
  let added = 0, finished = 0;
  let last: string | undefined;
  for (const video of videos) {
    const old = progress[video.id];
    const length = knownDuration(video.durationSeconds);
    if (action === "partial" && (length === null || !Number.isFinite(position) || position < 0 || position > length)) continue;
    last = video.id;
    const done = action === "watch" || (action === "partial" && position >= length!);
    const next = { done, seconds: action === "partial" ? position : 0 };
    added += Math.max(0, savedSeconds(video, next) - savedSeconds(video, old));
    if (done && !old?.done) finished++;
    if (action === "unwatch") delete progress[video.id];
    else progress[video.id] = next;
  }
  if (!last) return record;
  const resume = action !== "unwatch" ? last ?? record.resume : record.resume === last ? undefined : record.resume;
  const activity = { ...record.activity };
  if (added || finished) {
    const day = activity[date] ?? { seconds: 0, videos: 0, target: false };
    activity[date] = { ...day, seconds: Math.min(Number.MAX_SAFE_INTEGER, day.seconds + added), videos: day.videos + finished };
  }
  return { ...record, progress, resume, activity };
}

export function resumeVideo(videos: readonly Lesson[], record?: SavedPlaylist) {
  const index = videos.findIndex(video => video.id === record?.resume);
  const canResume = (video: Lesson) => !record?.progress[video.id]?.done && knownDuration(video.durationSeconds) !== null;
  if (index >= 0 && canResume(videos[index])) return videos[index];
  return videos.slice(index + 1).find(canResume) ?? videos.slice(0, index).find(canResume);
}

export function studyStreak(activity: SavedPlaylist["activity"], today: string) {
  const active = (day: number) => {
    const entry = activity[dateLabel(day)];
    return Boolean(entry && (entry.target || entry.seconds || entry.videos));
  };
  const current = ordinal(today);
  if (current === null) return 0;
  let day = active(current) ? current : current - 1;
  let count = 0;
  while (active(day--)) count++;
  return count;
}

export function remainingSelection(videos: readonly Lesson[], progress: SavedPlaylist["progress"]) {
  const remaining = videos.filter(video => !progress[video.id]?.done);
  const offsets = new Map(remaining.map(video => [video.id, savedSeconds(video, progress[video.id])]));
  return { remaining, offsets };
}
