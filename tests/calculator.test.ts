import { describe, expect, it } from "vitest";
import { DEMO_PLAYLIST, EXAMPLE_URL } from "../src/constants/demo";
import { duration, playlistStats, timestamp } from "../src/lib/duration";
import { playlistInput } from "../src/services/playlist";

describe("demo data boundary", () => {
  it("recognizes the example including whitespace", () => {
    expect(playlistInput.parse(` ${EXAMPLE_URL} `)).toBe(DEMO_PLAYLIST.id);
    expect(DEMO_PLAYLIST.source).toBe("demo");
  });
});
describe("playlist calculations", () => {
  it("derives totals, average and adjusted time from individual seconds", () => {
    const stats = playlistStats(DEMO_PLAYLIST, 1.5);
    expect(stats.count).toBe(12);
    expect(stats.total).toBe(19940);
    expect(stats.average).toBe(19940 / 12);
    expect(stats.adjusted).toBeCloseTo(19940 / 1.5, 10);
    expect(stats.saved + stats.adjusted).toBe(stats.total);
    expect(Math.ceil(stats.adjusted / (30 * 60))).toBe(8);
  });
  it("handles an empty playlist and original speed", () => {
    expect(playlistStats({ ...DEMO_PLAYLIST, videos: [] }, 1).average).toBeNull();
    expect(playlistStats(DEMO_PLAYLIST, 1).saved).toBe(0);
  });
  it("formats minutes and lesson timestamps", () => {
    expect(duration(3600)).toBe("1h 0m");
    expect(duration(65)).toBe("1m 5s");
    expect(timestamp(65)).toBe("1:05");
  });
});
