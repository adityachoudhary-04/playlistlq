import { describe, expect, it, vi } from "vitest";
import { compareDurations, playlistStats } from "../src/lib/duration";
import { activitySeries, combinePlaylists, comparePlaylist, cumulativeSeries, findSharedVideos, playlistMetadata, selectPlaylist } from "../src/lib/playlist-analytics";
import { newRecord } from "../src/lib/progress-store";
import { defaultSettings, scheduleStudy } from "../src/lib/study-plan";
import { indexVideos } from "../src/lib/video-selection";
import { loadPlaylist } from "../src/services/client-playlist";
import type { Lesson, Playlist } from "../src/types/playlist";

const lesson = (id: string, durationSeconds: number | null, options: Partial<Lesson> = {}): Lesson => ({ id, title: id, durationSeconds, ...options });
const playlist = (id: string, videos: Lesson[]): Playlist => ({ id, title: id, source: "youtube", description: "", creator: "Test", videos });
const today = "2026-12-05";
const settings = { ...defaultSettings(today), budget: 10, pause: 0, weekends: true };

describe("playlist analytics", () => {
  it("counts each real duration in exactly one range and summarizes the selected values", () => {
    const source = playlist("ranges", [0, 599, 600, 1799, 1800, 3599, 3600, null].map((seconds, i) => lesson(String(i), seconds)));
    const result = comparePlaylist(selectPlaylist(source), 2, settings);
    expect(result.metadata.bands.map(band => band.count)).toEqual([2, 2, 2, 1]);
    expect(result.stats).toMatchObject({ count: 8, known: 7, total: 11997, adjusted: 5998.5,
      average: 11997 / 7, median: 1799, shortest: 0, longest: 3600 });
    expect(result.studyDays).toBeNull();
  });

  it("shows the bounds and source of known dates and keeps exact views for distinct video IDs", () => {
    const large = "9007199254740993";
    const rows = indexVideos([
      lesson("a", 30, { videoId: "shared", viewCount: large, publishedAt: "2025-01-01T01:00:00Z" }),
      lesson("b", 40, { videoId: "shared", viewCount: large, publishedAt: "2025-01-01T01:00:00Z" }),
      lesson("c", null, { videoId: "private", availability: "private", publishedAt: "invalid" }),
      lesson("d", null, { videoId: "timeless", availability: "unknown-duration", viewCount: "0", publishedAt: "2020-02-06T00:00:00Z" }),
      lesson("e", 50, { viewCount: "4" }),
    ]);
    const result = playlistMetadata(rows);
    expect(result).toMatchObject({ available: 4, dated: 3, firstDate: Date.parse("2020-02-06"), lastDate: Date.parse("2025-01-01T01:00:00Z"),
      shortest: { video: { id: "a" } }, longest: { video: { id: "e" } }, viewsKnown: 3,
      totalViews: BigInt("9007199254740997"), averageViews: BigInt("3002399751580332") });
    expect(result.years).toEqual([{ label: "2020", count: 1 }, { label: "2025", count: 2 }]);
    expect(result.ranked.map(row => row.video.id)).toEqual(["a", "e", "d"]);
  });

  it("preserves positions and fixed overrides when charting selected entries", () => {
    const source = playlist("a", [lesson("a", 400, { position: 2 }), lesson("b", 200), lesson("c", null), lesson("d", 120, { position: 7 })]);
    const selected = new Set(["a", "c", "d"]);
    const overrides = new Map([["d", 4]]);
    const stats = playlistStats(source, 2, selected, overrides);
    const points = cumulativeSeries(indexVideos(source.videos).filter(row => selected.has(row.video.id)), stats.cumulative);
    expect(points).toEqual([{ label: "2", position: 2, original: 400, adjusted: 200 }, { label: "7", position: 7, original: 520, adjusted: 230 }]);
    expect(compareDurations(source.videos, selected, [1, 2, 4], overrides).map(point => point.seconds)).toEqual([430, 230, 130]);
  });

  it("samples long cumulative curves without losing their first point or total", () => {
    const source = playlist("long", Array.from({ length: 500 }, (_, index) => lesson(String(index), 10)));
    const { cumulative } = playlistStats(source, 2);
    const points = cumulativeSeries(indexVideos(source.videos), cumulative);
    expect(points).toHaveLength(120);
    expect(points[0].position).toBe(1);
    expect(points.at(-1)).toMatchObject({ position: 500, original: 5000, adjusted: 2500 });
  });

  it("keeps unavailable metadata and dates separate from legitimate zeroes", () => {
    const source = playlist("unknown", [lesson("a", null, { availability: "unavailable" })]);
    const { metadata, stats, studyDays } = comparePlaylist(selectPlaylist(source), 1, settings);
    expect(stats).toMatchObject({ known: 0, average: null, median: null, shortest: null, longest: null });
    expect(metadata).toMatchObject({ available: 0, viewsKnown: 0, averageViews: null, firstDate: null, lastDate: null });
    expect(studyDays).toBeNull();
    expect(activitySeries({}, today)).toEqual([]);
    const activity = activitySeries({ "2026-12-03": { seconds: 120, videos: 1, target: false },
      "2026-12-05": { seconds: 0, videos: 0, target: true } }, today);
    expect(activity.slice(-3)).toEqual([
      { label: "2026-12-03", seconds: 120, videos: 1, target: "—" },
      { label: "2026-12-04", seconds: 0, videos: 0, target: "—" },
      { label: today, seconds: 0, videos: 0, target: "Complete" },
    ]);
  });
});

describe("multiple playlists", () => {
  const a = playlist("first", [lesson("a", 1200, { videoId: "same" }), lesson("b", 600, { videoId: "same" }), lesson("c", 300), lesson("d", 60)]);
  const b = playlist("second", [lesson("a", 1200, { videoId: "same" }), lesson("b", 900), lesson("c", null)]);
  const first = selectPlaylist(a, { ...newRecord(a.id, 0), selected: ["c", "b", "a"], overrides: { a: 4 } });
  const second = selectPlaylist(b, { ...newRecord(b.id, 0), overrides: { b: 1 } });

  it("matches only cross-playlist video IDs and preserves original occurrence counts", () => {
    const match = findSharedVideos([first, second]);
    expect(match).toEqual([{ title: "a", videoId: "same", occurrences: new Map([[a.id, 2], [b.id, 1]]) }]);
    expect(findSharedVideos([first])).toEqual([]);
    expect(findSharedVideos([selectPlaylist(a, { ...newRecord(a.id, 0), selected: [] }), second])).toEqual([]);
  });

  it("calculates selected known durations, keeps occurrence identities separate, and applies playlist-specific overrides", () => {
    const result = combinePlaylists([first, second], 2, true);
    expect(result).toMatchObject({ total: 4200, adjusted: 2250, saved: 1950, known: 5, removed: 0 });
    expect(result.videos.map(video => video.id)).toEqual(["first:a", "first:b", "first:c", "second:a", "second:b", "second:c"]);
    expect([...result.overrides]).toEqual([["first:a", 4], ["second:b", 1]]);
    expect(result.videos.at(-1)?.durationSeconds).toBeNull();
  });

  it("excludes later playlists' shared entries without removing repeats in the first playlist", () => {
    const result = combinePlaylists([first, second], 2, false);
    expect(result).toMatchObject({ total: 3000, adjusted: 1650, saved: 1350, known: 4, removed: 1 });
    expect(result.videos.map(video => video.id)).toEqual(["first:a", "first:b", "first:c", "second:b", "second:c"]);
    expect(combinePlaylists([second, first], 2, false).videos.map(video => video.id))
      .toEqual(["second:a", "second:b", "second:c", "first:c"]);
  });

  it("generates a combined schedule in order and refuses to silently skip untimed videos", () => {
    const result = combinePlaylists([first, second], 2, false);
    expect(() => scheduleStudy(result.videos, 2, result.overrides, settings)).toThrow(/Duration unavailable/);
    const schedule = scheduleStudy(result.videos.filter(video => video.durationSeconds !== null), 2, result.overrides, settings);
    expect(schedule.watch).toBe(result.adjusted);
    expect(schedule.days.flatMap(day => day.segments).filter(segment => segment.complete).map(segment => segment.id))
      .toEqual(["first:a", "first:b", "first:c", "second:b"]);
    expect(comparePlaylist(first, 2, settings).studyDays).toBe(2);
  });

  it("reuses recent calculator lookups for comparison and refreshes stale results", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const request = vi.fn(async () => Response.json({ playlist: a }));
    vi.stubGlobal("fetch", request);
    try {
      await loadPlaylist(a.id);
      await expect(loadPlaylist(a.id, undefined, { reuse: true })).resolves.toEqual(a);
      expect(request).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(601_000);
      await loadPlaylist(a.id, undefined, { reuse: true });
      expect(request).toHaveBeenCalledTimes(2);
      await loadPlaylist(a.id);
      expect(request).toHaveBeenCalledTimes(3);
    } finally {
      vi.unstubAllGlobals();
      clock.mockRestore();
    }
  });
});
