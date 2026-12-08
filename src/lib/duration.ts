import type { Lesson, Playlist } from "../types/playlist";
import { validSpeed } from "./playback";

export type DurationFormat = "compact" | "clock" | "words";

export function knownDuration(seconds: number | null): number | null {
  return seconds !== null && Number.isFinite(seconds) && seconds >= 0 && seconds <= Number.MAX_SAFE_INTEGER ? seconds : null;
}

export function adjustedDuration(seconds: number, speed: number) {
  return (knownDuration(seconds) ?? 0) / (validSpeed(speed) ? speed : 1);
}

/** Compensated summation avoids accumulating rounding drift from per-video division. */
export function accumulator() {
  let total = 0;
  let correction = 0;
  return (value: number) => {
    const corrected = value - correction;
    const next = total + corrected;
    correction = (next - total) - corrected;
    total = next;
    return total;
  };
}

export function playlistStats(playlist: Playlist, speed: number, selected?: ReadonlySet<string>, overrides?: ReadonlyMap<string, number>) {
  const durations: number[] = [];
  const cumulative = new Map<string, number>();
  const sumOriginal = accumulator();
  const sumAdjusted = accumulator();
  let count = 0;
  let unavailable = 0;
  let total = 0;
  let adjusted = 0;
  for (const video of playlist.videos) {
    if (selected && !selected.has(video.id)) continue;
    count++;
    const seconds = knownDuration(video.durationSeconds);
    if (seconds === null) {
      if (video.availability === "private" || video.availability === "deleted" || video.availability === "unavailable") unavailable++;
      continue;
    }
    durations.push(seconds);
    total = sumOriginal(seconds);
    adjusted = sumAdjusted(adjustedDuration(seconds, effectiveSpeed(speed, overrides?.get(video.id))));
    cumulative.set(video.id, adjusted);
  }

  durations.sort((a, b) => a - b);
  const known = durations.length;
  const middle = Math.floor(known / 2);
  const median = known % 2 ? durations[middle] : known ? (durations[middle - 1] + durations[middle]) / 2 : null;
  const saved = total - adjusted;
  return {
    count, known, unavailable, excluded: count - known,
    total, adjusted, saved, percentSaved: total ? 100 * (saved / total) : null,
    average: known ? total / known : null, median,
    shortest: durations[0] ?? null, longest: durations[known - 1] ?? null, cumulative,
  };
}

export function effectiveSpeed(globalSpeed: number, override?: number) {
  return override !== undefined && validSpeed(override) ? override : globalSpeed;
}

export function compareDurations(videos: readonly Lesson[], selected: ReadonlySet<string>, speeds: readonly number[], overrides: ReadonlyMap<string, number>) {
  const atGlobalSpeed = accumulator();
  const atOverrideSpeed = accumulator();
  let original = 0;
  let overridden = 0;
  let known = 0;
  for (const video of videos) {
    const seconds = knownDuration(video.durationSeconds);
    if (!selected.has(video.id) || seconds === null) continue;
    known++;
    const override = overrides.get(video.id);
    if (override !== undefined && validSpeed(override)) overridden = atOverrideSpeed(adjustedDuration(seconds, override));
    else original = atGlobalSpeed(seconds);
  }
  return speeds.map(speed => ({
    speed,
    seconds: known ? original / (validSpeed(speed) ? speed : 1) + overridden : null,
  }));
}

export function duration(value: number, format: DurationFormat = "compact") {
  const seconds = Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  if (format === "clock") {
    return [hours, minutes, remainder].map(part => String(part).padStart(2, "0")).join(":");
  }
  if (format === "words") {
    const units: [number, string][] = [[Math.floor(hours / 24), "day"], [hours % 24, "hour"], [minutes, "minute"], [remainder, "second"]];
    return units.filter(([count]) => count > 0).map(([count, unit]) => `${count} ${unit}${count === 1 ? "" : "s"}`).join(" ") || "0 seconds";
  }
  // Keep the compact view readable for long playlists. The other formats show seconds.
  if (hours) {
    const roundedMinutes = Math.round(seconds / 60);
    return `${Math.floor(roundedMinutes / 60)}h ${roundedMinutes % 60}m`;
  }
  return minutes ? `${minutes}m ${remainder}s` : `${remainder}s`;
}

export function timestamp(value: number) {
  const seconds = Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  return seconds >= 3600 ? duration(seconds, "clock") : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
