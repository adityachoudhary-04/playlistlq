import { describe, expect, it } from "vitest";
import { adjustedDuration, compareDurations, duration, playlistStats, timestamp } from "../src/lib/duration";
import { parseSpeed, PRESET_SPEEDS } from "../src/lib/playback";
import { indexVideos, selectAll, selectRange, toggleVideo, visibleVideos } from "../src/lib/video-selection";
import type { Lesson, Playlist } from "../src/types/playlist";

function item(id: string, durationSeconds: number | null, fields?: Partial<Lesson>): Lesson {
  return { id, title: id, durationSeconds, ...fields };
}
function playlist(videos: Lesson[]): Playlist {
  return { source: "demo", id: "playlist", title: "Fixture", creator: "", description: "", videos };
}

describe("speed calculations", () => {
  it.each(PRESET_SPEEDS)("calculates the adjusted duration and signed savings at %s×", speed => {
    const stats = playlistStats(playlist([item("a", 120)]), speed);
    expect(stats.adjusted).toBeCloseTo(120 / speed, 12);
    expect(stats.saved).toBeCloseTo(120 - 120 / speed, 12);
    expect(stats.percentSaved).toBeCloseTo(100 * (1 - 1 / speed), 10);
  });
  it.each([0, -1, NaN, Infinity, 4.01])("uses 1× for an invalid global speed %s", speed => {
    expect(adjustedDuration(120, speed)).toBe(120);
    expect(playlistStats(playlist([item("a", 120)]), speed).percentSaved).toBe(0);
  });
  it.each(["", "0", "-2", "NaN", "Infinity", "4.1", "1.234", "1e0"])("rejects invalid speed input %s", value => expect(parseSpeed(value)).toBeNull());
  it.each([[".25", 0.25], ["4", 4], ["1.43", 1.43]] as const)("accepts custom speed %s", (input, expected) => {
    expect(parseSpeed(input)).toBe(expected);
  });
  it("computes median, average and extrema using original durations, including zero", () => {
    const videos = [item("a", 17), item("b", 0), item("c", 9), item("d", 20), item("e", null)];
    expect(playlistStats(playlist(videos), 2)).toMatchObject({ total: 46, adjusted: 23, average: 11.5, median: 13, shortest: 0, longest: 20 });
    expect(playlistStats(playlist(videos.slice(0, 3)), 1).median).toBe(9);
  });
  it("handles empty, zero-only and unknown selections", () => {
    const p = playlist([item("a", 0), item("b", null), item("c", -3), item("d", NaN), item("e", Infinity)]);
    expect(playlistStats(p, 2, new Set())).toMatchObject({ count: 0, known: 0, adjusted: 0, median: null, average: null, percentSaved: null });
    expect(playlistStats(p, 2)).toMatchObject({ count: 5, known: 1, excluded: 4, total: 0, adjusted: 0, median: 0, percentSaved: null });
    expect(playlistStats(p, 2, new Set(["b"]))).toMatchObject({ count: 1, known: 0, excluded: 1, average: null });
  });
  it("applies per-entry overrides and accumulates in original order", () => {
    const p = playlist([item("a", 3), item("b", null), item("c", 6), item("d", 1), item("e", 1000)]);
    const selected = new Set(["d", "c", "b", "a"]);
    const overrides = new Map([["c", 0.5], ["d", -1], ["e", 4]]);
    const stats = playlistStats(p, 3, selected, overrides);
    expect([...stats.cumulative]).toEqual([["a", 1], ["c", 13], ["d", 13 + 1 / 3]]);
    expect(stats.adjusted).toBeCloseTo(13 + 1 / 3, 12);
    expect(stats.saved).toBeLessThan(0);
    const compare = compareDurations(p.videos, selected, [0.5, 3], overrides);
    expect(compare[0].seconds).toBe(20);
    expect(compare[1].seconds).toBeCloseTo(stats.adjusted, 12);
    expect(compareDurations(p.videos, new Set(["b"]), [1], overrides)[0].seconds).toBeNull();
  });
  it("sums a large playlist without rounding each video to whole seconds", () => {
    const videos = Array.from({ length: 10000 }, (_, index) => item(String(index), 1));
    const stats = playlistStats(playlist(videos), 3);
    expect(stats.adjusted).toBeCloseTo(10000 / 3, 10);
    expect(stats.cumulative.get("9999")).toBe(stats.adjusted);
  });
  it("formats seconds, elapsed clock hours and days without rollover errors", () => {
    expect(duration(87300)).toBe("24h 15m");
    expect(duration(87300, "clock")).toBe("24:15:00");
    expect(duration(87300, "words")).toBe("1 day 15 minutes");
    expect(duration(3599.6, "clock")).toBe("01:00:00");
    expect(timestamp(59.6)).toBe("1:00");
    expect(duration(Infinity, "clock")).toBe("00:00:00");
  });
});

describe("playlist selection", () => {
  const entries = indexVideos([
    item("one", 0, { videoId: "duplicate", position: 24, title: "Introduction", publishedAt: "1970-01-01", viewCount: "9007199254740993" }),
    item("two", 600, { videoId: "duplicate", position: 25, title: "Second Intro", publishedAt: "2026-05-01", viewCount: "9007199254740992" }),
    item("three", 1800, { position: 59, title: "Practice", viewCount: "0" }),
    item("four", 1801, { position: 60, title: "Project", publishedAt: "2026-01-01" }),
    item("five", null, { position: 61, title: "Unknown" }),
  ]);
  const ids = (rows: typeof entries) => rows.map(row => row.video.id);
  it("selects all and toggles duplicate occurrences independently", () => {
    const all = selectAll(entries);
    expect([...all]).toEqual(ids(entries));
    const excluded = toggleVideo(all, "two");
    expect(excluded.has("one")).toBe(true);
    expect(excluded.has("two")).toBe(false);
    expect(all.has("two")).toBe(true);
    expect(toggleVideo(excluded, "two")).toEqual(all);
    expect(selectAll([])).toEqual(new Set());
  });
  it("can select none and reselect one entry", () => {
    const selected = toggleVideo(new Set(), "three");
    expect([...selected]).toEqual(["three"]);
    expect(toggleVideo(selected, "three")).toEqual(new Set());
  });
  it("selects inclusive ranges by original position even when there are gaps", () => {
    expect([...selectRange(entries, 25, 60, 61)!]).toEqual(["two", "three", "four"]);
    expect(selectRange(entries, 26, 58, 61)).toEqual(new Set());
    expect(selectRange(entries, 60, 25, 61)).toBeNull();
    expect(selectRange(entries, 0, 25, 61)).toBeNull();
    expect(selectRange(entries, 25.5, 61, 61)).toBeNull();
    expect(selectRange(entries, 25, 62, 61)).toBeNull();
  });
  it("filters title and duration independently of selection and includes boundary durations", () => {
    const selected = selectAll(entries);
    expect(ids(visibleVideos(entries, " INTRO ", "all", "original"))).toEqual(["one", "two"]);
    expect(ids(visibleVideos(entries, "", "short", "original"))).toEqual(["one"]);
    expect(ids(visibleVideos(entries, "", "medium", "original"))).toEqual(["two", "three"]);
    expect(ids(visibleVideos(entries, "", "long", "original"))).toEqual(["four"]);
    expect(ids(visibleVideos(entries, "", "unknown", "original"))).toEqual(["five"]);
    expect([...selected]).toEqual(ids(entries));
  });
  it.each([
    ["duration-asc", ["one","two","three","four","five"]],
    ["duration-desc", ["four","three","two","one","five"]],
    ["date-desc", ["two","four","one","three","five"]],
    ["date-asc", ["one","four","two","three","five"]],
    ["views-desc", ["one","two","three","four","five"]],
    ["views-asc", ["three","two","one","four","five"]],
  ] as const)("sorts by %s with unknown values last and restores original order", (sort, expected) => {
    expect(ids(visibleVideos(entries, "", "all", sort))).toEqual(expected);
    expect(ids(visibleVideos(entries, "", "all", "original"))).toEqual(["one","two","three","four","five"]);
  });
});
