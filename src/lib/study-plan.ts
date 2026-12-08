import { z } from "zod";
import type { Lesson } from "../types/playlist";
import { accumulator, adjustedDuration, knownDuration } from "./duration";
import { validSpeed } from "./playback";

const DAY = 86400000;
const LIMIT = 3660;
const EPS = 1e-7;
const LAST_DATE = Date.parse("9999-12-31T00:00:00Z") / DAY;

// Ordinals represent civil dates. Arithmetic never crosses a timezone or DST boundary.
export function ordinal(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time / DAY : null;
}
export function dateLabel(day: number) {
  return new Date(day * DAY).toISOString().slice(0, 10);
}
export function weekday(day: number) {
  return new Date(day * DAY).getUTCDay();
}
export function localToday(now: Date) {
  return [String(now.getFullYear()).padStart(4, "0"), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

const minutes = z.number().int().min(0).max(1440);
export const settingsSchema = z.object({
  mode: z.enum(["daily", "deadline"]),
  start: z.string().refine(value => ordinal(value) !== null),
  target: z.string().refine(value => ordinal(value) !== null),
  budget: minutes.min(1),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  weekends: z.boolean(),
  frequency: minutes.min(1), pause: minutes,
  notes: minutes, practice: minutes, revision: minutes,
});
export type PlanSettings = z.infer<typeof settingsSchema>;
export function defaultSettings(start: string): PlanSettings {
  return { mode: "daily", start, target: dateLabel(ordinal(start)! + 28), budget: 120,
    weekdays: [1,2,3,4,5,6,0], weekends: false, frequency: 50, pause: 10, notes: 0, practice: 0, revision: 0 };
}

export type Segment = { id: string; title: string; position: number; from: number; to: number; complete: boolean; watch: number };
export type StudyDay = { date: string; segments: Segment[]; watch: number; notes: number; practice: number; revision: number; breaks: number; total: number };
export type StudyPlan = {
  days: StudyDay[]; watch: number; total: number; available: number; achievable: boolean;
  dailyWatch: number | null; dailyTotal: number | null; weeklyTotal: number | null; videosPerDay: number | null;
};

function breakTime(active: number, interval: number, pause: number) {
  return Math.max(0, Math.ceil((active - EPS) / interval) - 1) * pause;
}

// Invert active time + breaks, allowing the session to stop before an unnecessary last break.
function activeCapacity(budget: number, interval: number, pause: number) {
  const cycles = Math.floor(budget / (interval + pause));
  return cycles * interval + Math.min(interval, budget - cycles * (interval + pause));
}

export function scheduleStudy(videos: readonly Lesson[], speed: number, overrides: ReadonlyMap<string, number>, settings: PlanSettings, offsets?: ReadonlyMap<string, number>): StudyPlan {
  if (!settingsSchema.safeParse(settings).success) throw new Error("Use whole minutes and a daily budget between 1 minute and 24 hours.");
  if (!videos.length) throw new Error("Select at least one video to plan.");
  if (!validSpeed(speed)) throw new Error("Choose a playback speed from 0.25× to 4×.");
  const start = ordinal(settings.start);
  const deadline = settings.mode === "deadline";
  const target = deadline ? ordinal(settings.target) : null;
  if (start === null || (deadline && (target === null || target < start))) throw new Error("Use valid dates with the deadline on or after the start date.");
  if (target !== null && target - start >= LIMIT) throw new Error("Choose a deadline within ten years of the start.");
  const allowed = new Set(settings.weekdays.filter(d => settings.weekends || (d !== 0 && d !== 6)));
  if (!allowed.size) throw new Error("Choose at least one eligible study day.");
  const unknown = videos.filter(v => knownDuration(v.durationSeconds) === null);
  if (unknown.length) throw new Error(`Duration unavailable for ${unknown.length} selected video(s), including “${unknown[0].title}”. Deselect these entries to generate a complete schedule.`);

  const items = videos.map((video, index) => {
    const rate = overrides.get(video.id) ?? speed;
    if (!validSpeed(rate)) throw new Error("A selected video has an invalid speed override.");
    const seconds = video.durationSeconds!;
    const start = Math.min(seconds, knownDuration(offsets?.get(video.id) ?? 0) ?? 0);
    return { video, position: video.position ?? index + 1, rate, seconds, start, watch: adjustedDuration(seconds - start, rate) };
  });
  const sumWatch = accumulator();
  let watch = 0;
  for (const item of items) watch = sumWatch(item.watch);
  const factor = 1 + (settings.notes + settings.practice + settings.revision) / 60;
  const interval = settings.frequency * 60;
  const pause = settings.pause * 60;
  const capacity = activeCapacity(settings.budget * 60, interval, pause);
  let available = 0;
  const weeks = new Set<number>();
  if (target !== null) {
    for (let day = start; day <= target; day++) {
      if (!allowed.has(weekday(day))) continue;
      available++;
      weeks.add(day - (weekday(day) + 6) % 7);
    }
  }
  const dailyWatch = available ? watch / available : null;
  const requiredActive = dailyWatch === null ? null : dailyWatch * factor;
  const dailyTotal = requiredActive === null ? null : requiredActive + breakTime(requiredActive, interval, pause);
  const achievable = !deadline || (dailyTotal !== null && dailyTotal <= settings.budget * 60 + EPS);
  const dailyCapacity = achievable && requiredActive !== null ? Math.min(requiredActive, capacity) : capacity;
  const days: StudyDay[] = [];
  let index = 0;
  let from = items[0].start;
  let sourceCorrection = 0;
  let total = 0;
  for (let date = start; index < items.length; date++) {
    if (date - start >= LIMIT || date > LAST_DATE) throw new Error("This workload exceeds the supported ten-year schedule. Increase the daily budget or reduce the selection.");
    if (!allowed.has(weekday(date))) continue;
    const day: StudyDay = { date: dateLabel(date), segments: [], watch: 0, notes: 0, practice: 0, revision: 0, breaks: 0, total: 0 };
    const sumDay = accumulator();
    while (index < items.length) {
      const item = items[index];
      const room = Math.max(0, dailyCapacity / factor - day.watch);
      const remaining = (item.seconds - from) / item.rate;
      if (remaining > 0 && room <= 0) break;
      const complete = remaining <= room + EPS / factor;
      // Carry source-offset rounding forward across long, fractional-speed videos.
      const delta = room * item.rate - sourceCorrection;
      const to = complete ? item.seconds : Math.min(item.seconds, from + delta);
      if (!complete && to <= from) break;
      const segmentWatch = (to - from) / item.rate;
      day.segments.push({ id: item.video.id, title: item.video.title, position: item.position, from, to, watch: segmentWatch, complete });
      day.watch = sumDay(segmentWatch);
      if (!complete) { sourceCorrection = (to - from) - delta; from = to; break; }
      sourceCorrection = 0;
      index++;
      from = items[index]?.start ?? 0;
    }
    day.notes = day.watch * settings.notes / 60;
    day.practice = day.watch * settings.practice / 60;
    day.revision = day.watch * settings.revision / 60;
    day.breaks = breakTime(day.watch * factor, interval, pause);
    day.total = day.watch + day.notes + day.practice + day.revision + day.breaks;
    days.push(day);
    total += day.total;
  }
  return { days, watch, total, available, achievable, dailyWatch, dailyTotal,
    weeklyTotal: dailyTotal !== null ? dailyTotal * available / weeks.size : null,
    videosPerDay: available ? videos.length / available : null };
}
