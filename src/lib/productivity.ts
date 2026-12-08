import { z } from "zod";
import { playlistInput } from "../services/playlist";
import { dateLabel, ordinal, type StudyPlan } from "./study-plan";
import type { Lesson } from "../types/playlist";
import { identifier as id, itemId } from "./item-id";

const speed = z.number().min(.25).max(4);
export const shareSchema = z.object({ playlist: playlistInput.pipe(id), speed, selected: z.array(itemId).optional(), overrides: z.record(itemId,speed).default({}) }).strict();
export type SharedSelection = z.infer<typeof shareSchema>;
export function shareUrl(origin: string, data: SharedSelection) {
  const url = new URL("/", origin);
  url.hash = new URLSearchParams({ plan: JSON.stringify(shareSchema.parse(data)) }).toString();
  if (url.href.length > 16000) throw new Error("This selection is too large for a share link.");
  return url.href;
}
export function readShare(hash: string) {
  if (!hash.startsWith("#plan=")) return undefined;
  try { return hash.length <= 16000 ? shareSchema.parse(JSON.parse(new URLSearchParams(hash.slice(1)).get("plan") ?? "")) : null; }
  catch { return null; }
}
const comparisonSchema = z.object({ playlists: z.array(shareSchema).min(1).max(8).refine(list => new Set(list.map(p=>p.playlist)).size === list.length), speed, includeDuplicates: z.boolean() }).strict();
export type SharedComparison = z.infer<typeof comparisonSchema>;
export function comparisonUrl(origin: string, input: SharedComparison) {
  const url = new URL("/compare",origin);
  url.hash = new URLSearchParams({compare:JSON.stringify(comparisonSchema.parse(input))}).toString();
  if (url.href.length > 16000) throw new Error("This comparison is too large for a share link.");
  return url.href;
}
export function readComparison(hash: string) {
  if (!hash.startsWith("#compare=")) return undefined;
  try { return hash.length <= 16000 ? comparisonSchema.parse(JSON.parse(new URLSearchParams(hash.slice(1)).get("compare") ?? "")) : null; }
  catch { return null; }
}
export function requiredSpeed(seconds: number, minutes: number) {
  return Number.isFinite(seconds) && seconds >= 0 && Number.isFinite(minutes) && minutes > 0 ? seconds / (minutes * 60) : null;
}
export function elapsedMs(banked: number, started: number | null, now: number) {
  return banked + (started === null ? 0 : Math.max(0, now - started));
}
export function focusPhase(elapsed: number, focus: number, pause: number) {
  const position = elapsed % (focus + pause);
  return position < focus ? { label: "Focus", left: focus - position } : { label: "Break", left: focus + pause - position };
}
export function csv(rows: (string | number | null)[][]) {
  return "\uFEFF" + rows.map(row => row.map(cell => {
    let value = String(cell ?? "");
    if (typeof cell === "string" && /^(?:\s*[=+@＝＋＠－-]|[\t\r\n])/.test(value)) value = "'" + value;
    return '"' + value.replaceAll('"','""') + '"';
  }).join(",")).join("\r\n");
}
export function videoCsv(videos: readonly Lesson[], rate: number, overrides: ReadonlyMap<string,number>) {
  return csv([["Playlist item","Video ID","Title","Source seconds","Speed","Watching seconds","Published","Views"], ...videos.map(v => {
    const speed = overrides.get(v.id) ?? rate;
    return [v.id,v.videoId ?? null,v.title,v.durationSeconds,speed,v.durationSeconds === null ? null : v.durationSeconds / speed,v.publishedAt ?? null,v.viewCount ?? null];
  })]);
}
export function scheduleCsv(plan: StudyPlan) {
  return csv([["Date","Video","Start seconds","End seconds","Segment watching seconds","Daily notes seconds","Daily practice seconds","Daily revision seconds","Daily break seconds","Daily total seconds"],
    ...plan.days.flatMap(d => d.segments.map((s,i) => [d.date,s.title,s.from,s.to,s.watch,...(i === 0 ? [d.notes,d.practice,d.revision,d.breaks,d.total] : [null,null,null,null,null])]))]);
}
function fold(line: string) {
  const encoder = new TextEncoder();
  let length = 0, result = "";
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (length + bytes > 75) { result += "\r\n "; length = 1; }
    result += character;
    length += bytes;
  }
  return result;
}
export function calendarFile(plan: StudyPlan, identifier: string, now: Date) {
  const stamp = now.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const escape = (s: string) => s.replaceAll("\\","\\\\").replace(/\r\n|[\r\n]/g,"\\n").replace(/[,;]/g,m => "\\" + m);
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//PlaylistIQ//Study Planner//EN",...plan.days.flatMap(d => [
    "BEGIN:VEVENT","UID:" + identifier + "-" + d.date + "@playlistiq","DTSTAMP:" + stamp,"DTSTART;VALUE=DATE:" + d.date.replaceAll("-",""),
    "DTEND;VALUE=DATE:" + dateLabel(ordinal(d.date)! + 1).replaceAll("-",""),"SUMMARY:PlaylistIQ study session",
    "DESCRIPTION:" + escape(d.segments.map(s => s.title + " (" + Math.floor(s.from) + "–" + Math.ceil(s.to) + " s)").join("\n")),"END:VEVENT"
  ]),"END:VCALENDAR",""].map(fold).join("\r\n");
}
export const collectionSchema = z.object({
  id, name: z.string().trim().min(1).max(120), speed,
  items: z.array(z.object({ playlist: id, item: itemId, video: id.nullable(), done: z.boolean() }))
    .refine(items => new Set(items.map(i => i.playlist + ":" + i.item)).size === items.length),
});
export type Collection = z.infer<typeof collectionSchema>;
export function appendSelection(collection: Collection, playlist: string, videos: readonly Lesson[]) {
  const entries = new Set(collection.items.map(i => i.playlist + ":" + i.item));
  const ids = new Set(collection.items.flatMap(i => i.video ? [i.video] : []));
  const items = [...collection.items];
  let duplicates = 0;
  for (const v of videos) {
    if (entries.has(playlist + ":" + v.id) || (v.videoId && ids.has(v.videoId))) { duplicates++; continue; }
    entries.add(playlist + ":" + v.id);
    if (v.videoId) ids.add(v.videoId);
    items.push({ playlist, item: v.id, video: v.videoId ?? null, done: false });
  }
  return { collection: { ...collection, items }, duplicates };
}
export function downloadText(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text],{type}));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
