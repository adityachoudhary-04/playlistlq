import { collectionSchema } from "./productivity";
import { z } from "zod";
import { ordinal, settingsSchema } from "./study-plan";
import { validSpeed } from "./playback";
import { identifier, itemId } from "./item-id";

export const STORAGE_KEY = "playlistiq.library";
export const STORAGE_LIMIT = 2_000_000;
export const BACKUP_LIMIT = 8_000_000;
export const PREVIEW_TTL = 24 * 60 * 60 * 1000;

const playlistId = identifier.refine(value => /^(?:[\w-]{10,128}|LL|WL|HL|FL|RDMM)$/.test(value));
const seconds = z.number().min(0).max(Number.MAX_SAFE_INTEGER);
const speed = z.number().refine(validSpeed);
const date = z.string().refine(value => ordinal(value) !== null);
const progress = z.object({ seconds, done: z.boolean() });
const daily = z.object({ seconds, videos: z.number().int().nonnegative(), target: z.boolean() });
const record = z.object({
  annotations: z.record(itemId,z.object({ note: z.string().max(8000), stamps: z.array(seconds).max(500) })).optional(),
  id: playlistId, name: z.string().trim().min(1).max(120).optional(), favorite: z.boolean(),
  accessed: z.number().int().nonnegative().max(8640000000000000), selected: z.array(itemId).optional(),
  speed: speed.optional(), overrides: z.record(itemId, speed),
  progress: z.record(itemId, progress), resume: itemId.optional(), activity: z.record(date, daily),
});
export const previewThumbnail = z.url().max(2048).refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.port &&
    (url.hostname === "img.youtube.com" || [".ytimg.com", ".googleusercontent.com", ".ggpht.com"].some(suffix => url.hostname.endsWith(suffix)));
});
const preview = z.object({
  title: z.string().max(500), thumbnail: previewThumbnail.nullable(), seconds,
  entries: z.number().int().nonnegative(), completed: z.number().int().nonnegative(),
  fetched: z.number().int().nonnegative(),
});
const planner = settingsSchema;
const backup = z.object({
  collections: z.array(collectionSchema).refine(list => new Set(list.map(c => c.id)).size === list.length).default([]),
  version: z.literal(1), records: z.record(playlistId, record),
  active: playlistId.nullable().optional(), speed, planner: planner.optional(),
}).refine(data => Object.entries(data.records).every(([id, entry]) => id === entry.id) &&
  (!data.active || Object.hasOwn(data.records, data.active)), "Invalid playlist references.");

export type DayActivity = z.infer<typeof daily>;
export type WatchProgress = z.infer<typeof progress>;
export type SavedPlaylist = z.infer<typeof record>;
export type Preview = z.infer<typeof preview>;
export type Library = z.infer<typeof backup> & { previews: Record<string, Preview> };

export function emptyLibrary(): Library {
  return { version: 1, collections: [], records: {}, previews: {}, speed: 1.5 };
}

export function newRecord(id: string, accessed: number): SavedPlaylist {
  return { id, accessed, favorite: false, overrides: {}, progress: {}, activity: {} };
}

export function prunePreviews(data: Library, now: number) {
  const previews = Object.fromEntries(Object.entries(data.previews).filter(([id, value]) =>
    Object.hasOwn(data.records, id) && now >= value.fetched && now - value.fetched < PREVIEW_TTL));
  return Object.keys(previews).length === Object.keys(data.previews).length ? data : { ...data, previews };
}

function parseStoredJson(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (key === "__proto__") throw new Error("Invalid storage key");
    return value;
  });
}

export function readLibrary(storage: Pick<Storage, "getItem">, now: number) {
  const empty = emptyLibrary();
  let raw: string | null;
  try { raw = storage.getItem(STORAGE_KEY); }
  catch { return { data: empty, snapshot: undefined, issue: "unavailable" as const }; }
  if (raw !== null) {
    try {
      if (raw.length > STORAGE_LIMIT) throw new Error("Storage limit");
      const json = parseStoredJson(raw) as { previews?: unknown; planner?: unknown } | null;
      // Older versions could save a planner date that their own reader rejected.
      const invalidPlanner = json?.planner !== undefined && !planner.safeParse(json.planner).success;
      if (invalidPlanner && json) delete json.planner;
      const parsed = backup.safeParse(json);
      if (!parsed.success) return { data: empty, snapshot: raw, issue: "invalid" as const };
      const previews = z.record(playlistId, preview).safeParse(json?.previews ?? {});
      const data = { ...parsed.data, previews: previews.success ? previews.data : {} };
      const current = prunePreviews(data, now);
      return { data: current, snapshot: raw, issue: null, cleanup: invalidPlanner || !previews.success || current !== data };
    } catch { return { data: empty, snapshot: raw, issue: "invalid" as const }; }
  }
  try {
    const oldSpeed = Number(storage.getItem("playlistiq.speed"));
    if (validSpeed(oldSpeed)) empty.speed = oldSpeed;
    const legacyPlanner = planner.safeParse(JSON.parse(storage.getItem("playlistiq.planner.v1") ?? "null"));
    if (legacyPlanner.success) empty.planner = legacyPlanner.data;
  } catch { /* The old planner preference may be absent or malformed. */ }
  return { data: empty, snapshot: raw, issue: null };
}

export function exportProgress(data: Library) {
  const { version, active, records, speed, planner, collections } = data;
  return JSON.stringify({ version, active, records, speed, planner, collections });
}

export function importProgress(raw: string): Library | null {
  if (raw.length > BACKUP_LIMIT) return null;
  try {
    const result = backup.safeParse(parseStoredJson(raw));
    return result.success ? { ...result.data, previews: {} } : null;
  } catch { return null; }
}
