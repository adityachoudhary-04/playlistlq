import { describe, expect, it } from "vitest";
import { exportProgress, emptyLibrary, importProgress, newRecord, PREVIEW_TTL, readLibrary, STORAGE_KEY } from "../src/lib/progress-store";
import { remainingSelection, resumeVideo, studyStreak, summarizeProgress, updateProgress } from "../src/lib/progress";
import { defaultSettings, scheduleStudy } from "../src/lib/study-plan";
import type { Lesson } from "../src/types/playlist";

const first = "PLfirstPlaylist";
const second = "PLsecondPlaylist";
const today = "2026-12-04";
const video = (id: string, durationSeconds: number | null): Lesson => ({ id, title: id, durationSeconds, videoId: "same" });
const videos = [video("a", 600), video("b", 300), video("c", null)];
const read = (values: Record<string, string>, time = 1000) => readLibrary({ getItem: key => values[key] ?? null }, time);

describe("manual progress", () => {
  it("keeps the resume position after an invalid partial update", () => {
    const record = updateProgress(newRecord(first,0),[videos[0]],"partial",today,20);
    expect(updateProgress(record,[videos[2]],"partial",today,99)).toBe(record);
  });
  it("tracks repeated playlist entries independently and uses actual remaining times", () => {
    const partial = updateProgress(newRecord(first, 0), videos.slice(0, 1), "partial", today, 200);
    const done = updateProgress(partial, videos.slice(1, 2), "watch", today);
    expect(done.progress).toEqual({ a: { seconds: 200, done: false }, b: { seconds: 0, done: true } });
    expect(summarizeProgress(videos, done.progress, 2, new Map([["a", 4]])))
      .toMatchObject({ completed: 1, left: 2, watched: 500, remaining: 400, adjusted: 100, unknown: 1 });
    expect(done.activity[today]).toEqual({ seconds: 500, videos: 1, target: false });
  });
  it("uses the last saved unfinished entry and then finds another unfinished entry", () => {
    const partial = updateProgress(newRecord(first, 0), videos.slice(1, 2), "partial", today, 20);
    expect(resumeVideo(videos, partial)?.id).toBe("b");
    const done = updateProgress(partial, videos.slice(1, 2), "watch", today);
    expect(resumeVideo(videos, done)?.id).toBe("a");
  });
  it("can mark previous entries together and undo a completion without erasing activity", () => {
    const done = updateProgress(newRecord(first, 0), videos.slice(0, 2), "watch", today);
    const result = updateProgress(done, videos.slice(1, 2), "unwatch", today);
    expect(result.progress.b).toBeUndefined();
    expect(result.progress.a.done).toBe(true);
    expect(result.activity[today]).toEqual({ seconds: 900, videos: 2, target: false });
  });
  it("rejects invalid offsets, clamps stale offsets and handles unknown and zero durations", () => {
    const record = newRecord(first, 0);
    for (const offset of [-1, Infinity, 601]) {
      expect(updateProgress(record, videos.slice(0, 1), "partial", today, offset).progress).toEqual({});
    }
    const summary = summarizeProgress([video("a", 200), video("b", 0), video("c", null)],
      { a: { seconds: 500, done: false }, b: { seconds: 0, done: true } }, 2, new Map());
    expect(summary).toMatchObject({ watched: 200, remaining: 0, completed: 1, unknown: 1, byTime: 100 });
    expect(summarizeProgress([], {}, 2, new Map()).byCount).toBeNull();
  });
  it("regenerates a split schedule with source offsets and omits completed items", () => {
    const { remaining, offsets } = remainingSelection(videos.slice(0, 2),
      { a: { seconds: 240, done: false }, b: { seconds: 0, done: true } });
    const result = scheduleStudy(remaining, 2, new Map(), { ...defaultSettings(today), budget: 2 }, offsets);
    expect(result.watch).toBe(180);
    expect(result.days.flatMap(day => day.segments)).toMatchObject([
      { id: "a", from: 240, to: 480, complete: false }, { id: "a", from: 480, to: 600, complete: true },
    ]);
  });
  it("counts watch and target days with a one-day in-progress window", () => {
    const activity = {
      "2026-12-02": { seconds: 60, videos: 0, target: false },
      "2026-12-03": { seconds: 0, videos: 0, target: true },
      "2026-12-05": { seconds: 60, videos: 0, target: false },
    };
    expect(studyStreak(activity, today)).toBe(2);
    expect(studyStreak(activity, "2026-12-05")).toBe(1);
  });
});

describe("versioned progress storage", () => {
  const library = {
    ...emptyLibrary(),
    active: first,
    records: {
      [first]: { ...newRecord(first, 10), favorite: true, name: "Course A", selected: ["a"], speed: 2, overrides: { a: 1.25 },
        progress: { a: { seconds: 123.5, done: false } } },
      [second]: { ...newRecord(second, 20), selected: [], progress: { a: { seconds: 0, done: true } } },
    },
    planner: defaultSettings(today),
    previews: { [first]: { title: "Remote metadata", thumbnail: null, seconds: 900, entries: 2, completed: 0, fetched: 1000 } },
  };
  it("rehydrates separate playlists and selections after a reload", () => {
    expect(read({ [STORAGE_KEY]: JSON.stringify(library) }).data).toEqual(library);
  });
  it("preserves other user data when an older planner saved an unsupported date", () => {
    const raw = JSON.stringify({ ...library, planner: { ...library.planner, start: "10000-01-01" } });
    const result = read({ [STORAGE_KEY]: raw });
    expect(result.issue).toBeNull();
    expect(result.data.records).toEqual(library.records);
    expect(result.data.planner).toBeUndefined();
    expect(result.cleanup).toBe(true);
  });
  it("can restore an exported in-memory backup larger than the local storage limit", () => {
    const annotations = Object.fromEntries(Array.from({ length: 260 }, (_, i) =>
      [String(i), { note: "a".repeat(8000), stamps: [] }]));
    const records = { [first]: { ...newRecord(first, 10), annotations } };
    const exported = exportProgress({ ...emptyLibrary(), records });
    expect(exported.length).toBeGreaterThan(2_000_000);
    expect(importProgress(exported)?.records).toEqual(records);
  });
  it("migrates saved Phase 4 settings without requiring a library", () => {
    expect(read({ "playlistiq.speed": "1.75", "playlistiq.planner.v1": JSON.stringify(library.planner) }).data)
      .toMatchObject({ version: 1, speed: 1.75, planner: library.planner, records: {} });
    expect(read({ "playlistiq.speed": "4", "playlistiq.planner.v1": "broken" }).data.speed).toBe(4);
  });
  it("prunes expired previews while keeping progress and preferences", () => {
    const loaded = read({ [STORAGE_KEY]: JSON.stringify(library) }, 1000 + PREVIEW_TTL);
    expect(loaded).toMatchObject({ cleanup: true, data: { previews: {}, records: library.records } });
  });
  it("recovers safely from malformed and unavailable storage", () => {
    for (const raw of ["{", "null", "{\"version\":42}", "x".repeat(2_000_001)]) {
      expect(read({ [STORAGE_KEY]: raw })).toMatchObject({ data: emptyLibrary(), issue: "invalid" });
    }
    expect(readLibrary({ getItem: () => { throw new Error(); } }, 1)).toMatchObject({ data: emptyLibrary(), issue: "unavailable" });
  });
  it("exports only user data and validates restoration", () => {
    const backup = exportProgress(library);
    expect(backup).not.toContain("Remote metadata");
    expect(importProgress(backup)).toEqual({ ...library, previews: {} });
    expect(importProgress("{")).toBeNull();
    expect(importProgress(backup.replace("123.5", "-1"))).toBeNull();
    expect(importProgress(backup.replace('"version":1','"version":9'))).toBeNull();
    expect(importProgress(backup.replace('"a":{"seconds"', '"__proto__":{"seconds"'))).toBeNull();
    expect(importProgress(JSON.stringify({ ...library, active: "PLAbsentPlaylist" }))).toBeNull();
  });
});
