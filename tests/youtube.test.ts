import { describe, expect, it, vi } from "vitest";
import { playlistInput } from "../src/services/playlist";
import { parseIsoDuration } from "../src/lib/iso-duration";
import { playlistStats } from "../src/lib/duration";
import { fetchPlaylist } from "../src/server/youtube/lookup";
import { createLookupStore } from "../src/server/youtube/store";
import { LookupError } from "../src/server/youtube/errors";
import { DEMO_PLAYLIST } from "../src/constants/demo";

const id = "PLKnIA16_RmvYuZauWaPlRTC54KxSNLtNn";
const meta = (count: number) => ({ items: [{ id, snippet: { title: "Course", channelId: "UCtest", channelTitle: "Teacher" }, contentDetails: { itemCount: count } }] });
const item = (position: number, videoId: string, title = "Lecture") => ({ id: "item" + position, snippet: { position, title }, contentDetails: { videoId } });
const video = (id: string, duration = "PT2M", broadcast = "none") => ({
  id, snippet: { title: "Video " + id, liveBroadcastContent: broadcast, publishedAt: "2024-01-01T00:00:00Z", thumbnails: { medium: { url: "https://i.ytimg.com/vi/sample/mqdefault.jpg" } } },
  contentDetails: { duration }, statistics: { viewCount: "9007199254740993" },
});
function mockFetch(reply: (url: URL) => unknown) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    expect(url.origin).toBe("https://www.googleapis.com");
    expect(url.searchParams.has("key")).toBe(false);
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("test");
    return Response.json(reply(url));
  });
}
describe("playlist inputs", () => {
  it.each([id, "  " + id + "  ", "https://youtube.com/playlist?list=" + id, "www.youtube.com/watch?v=abc&list=" + id + "&index=3",
    "https://music.youtube.com/playlist?list=" + id, "https://youtu.be/abc?t=1&list=" + id, "https://m.youtube.com/shorts/abc?list=" + id])("extracts %s", input => {
    expect(playlistInput.parse(input)).toBe(id);
  });
  it.each(["", "abc", "constructor", "toLocaleString", "https://www.youtube.com/watch?v=abc", "https://youtube.com.evil.org/playlist?list=" + id, "ftp://youtube.com/playlist?list=" + id,
    "https://x@youtube.com/playlist?list=" + id, "https://youtube.com/redirect?list=" + id, "https://youtube.com/playlist?list=bad%20entry",
    "https://youtube.com/watch?list=" + id + "&list=" + id])("rejects %s", input => expect(playlistInput.safeParse(input).success).toBe(false));
});
describe("ISO durations", () => {
  it.each([["PT0S", 0], ["PT20M", 1200], ["P2DT3H4M5S", 183845], ["P1D", 86400], ["PT1.5S", 1.5], ["P0D", 0]] as const)("parses %s", (value, seconds) => expect(parseIsoDuration(value)).toBe(seconds));
  it.each([undefined, "", "PT", "P", "PT-2S", "P1M", "P1DT", "PT999999999999999999999H"])("keeps %s unknown", value => expect(parseIsoDuration(value)).toBeNull());
});
describe("YouTube reads", () => {
  it("paginates entries, batches unique IDs by 50, preserves item identity and handles unordered details", async () => {
    const all = Array.from({ length: 53 }, (_, i) => item(i, i === 52 ? "v0" : "v" + i));
    const batches: number[] = [];
    const fetcher = mockFetch(url => {
      if (url.pathname.endsWith("/playlists")) return meta(53);
      if (url.pathname.endsWith("/playlistItems")) {
        expect(url.searchParams.get("maxResults")).toBe("50");
        return url.searchParams.get("pageToken") === "next" ? { items: all.slice(50) } : { items: all.slice(0, 50), nextPageToken: "next" };
      }
      const ids = url.searchParams.get("id")!.split(",");
      batches.push(ids.length);
      return { items: ids.reverse().map(v => video(v)) };
    });
    const result = await fetchPlaylist(id, "test", fetcher);
    expect(batches).toEqual([50, 2]);
    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(result.videos.map(v => v.id)).toEqual(all.map(v => v.id));
    expect(result.videos[52]).toMatchObject({ videoId: "v0", id: "item52", position: 53, viewCount: "9007199254740993", publishedAt: "2024-01-01T00:00:00Z", durationSeconds: 120 });
    expect(playlistStats(result, 1).total).toBe(53 * 120);
  });
  it("counts each occurrence once when successive pages overlap", async () => {
    const result = await fetchPlaylist(id, "test", mockFetch(url => {
      if (url.pathname.endsWith("/playlists")) return meta(2);
      if (url.pathname.endsWith("/videos")) return {items:[video("same")]};
      return url.searchParams.has("pageToken") ? {items:[item(0,"same"),item(1,"same")]} : {items:[item(0,"same")],nextPageToken:"second"};
    }));
    expect(result.videos.map(v => v.id)).toEqual(["item0","item1"]);
    expect(playlistStats(result,1).total).toBe(240);
  });
  it("excludes inaccessible entries, ongoing streams and unknown durations but includes confirmed zero", async () => {
    const all = [item(0,"a"),item(1,"b","Private video"),item(2,"c","Deleted video"),item(3,"d"),item(4,"e"),item(5,"f"),item(6,"g"),item(7,"h")];
    const result = await fetchPlaylist(id, "test", mockFetch(url => url.pathname.endsWith("/playlists") ? meta(8) :
      url.pathname.endsWith("/playlistItems") ? { items: all } : { items: [video("a"), video("e","PT0S","live"),video("f","P0D","upcoming"),video("g",""),video("h","PT0S")] }));
    expect(result.videos.map(v => v.availability)).toEqual(["available","private","deleted","unavailable","live","upcoming","unknown-duration","available"]);
    expect(result.videos.map(v => v.durationSeconds)).toEqual([120,null,null,null,null,null,null,0]);
    expect(playlistStats(result, 2)).toMatchObject({ excluded: 6, unavailable: 3, known: 2, total: 120, average: 60, adjusted: 60 });
  });
  it("returns empty playlists in one call", async () => {
    const fetcher = mockFetch(() => meta(0));
    expect((await fetchPlaylist(id, "test", fetcher)).videos).toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("accepts a zero-result response when Google omits the empty items array", async () => {
    await expect(fetchPlaylist(id, "test", mockFetch(() => ({pageInfo:{totalResults:0}})))).rejects.toMatchObject({code:"missing"});
  });
  it("maps an expired request deadline to a retryable timeout", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(AbortSignal.abort());
    try {
      await expect(fetchPlaylist(id, "test", async (_url, init) => {
        init?.signal?.throwIfAborted();
        return Response.json(meta(0));
      })).rejects.toMatchObject({code:"timeout", status:504});
    } finally { timeout.mockRestore(); }
  });
  it("keeps processing uploads with placeholder zero durations out of totals", async () => {
    const result = await fetchPlaylist(id,"test",mockFetch(url => url.pathname.endsWith("/playlists") ? meta(1) :
      url.pathname.endsWith("/playlistItems") ? {items:[item(0,"new")]} :
      {items:[{...video("new","P0D"),status:{uploadStatus:"uploaded"}}]}));
    expect(result.videos[0]).toMatchObject({durationSeconds:null, availability:"unknown-duration"});
  });
  it("stops a repeated page token", async () => {
    const fetcher = mockFetch(url => url.pathname.endsWith("/playlists") ? meta(1) : { items: [], nextPageToken: "loop" });
    await expect(fetchPlaylist(id, "test", fetcher)).rejects.toMatchObject({code:"upstream"});
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("bounds a lookup whose upstream pages keep changing tokens", async () => {
    let pages = 0;
    const fetcher = mockFetch(url => url.pathname.endsWith("/playlists") ? meta(1) : {items:[], nextPageToken:String(++pages)});
    await expect(fetchPlaylist(id, "test", fetcher)).rejects.toMatchObject({code:"size"});
    expect(pages).toBe(200);
  });
  it("combines 5,000 entries in source order using 100 item pages and 100 detail batches", async () => {
    const fetcher = mockFetch(url => {
      if (url.pathname.endsWith("/playlists")) return meta(5000);
      if (url.pathname.endsWith("/videos")) return {items:url.searchParams.get("id")!.split(",").reverse().map(v => video(v))};
      const page = Number(url.searchParams.get("pageToken") ?? 0);
      return {items:Array.from({length:50}, (_, i) => item(page * 50 + i, "v" + (page * 50 + i))),
        nextPageToken:page < 99 ? String(page + 1) : undefined};
    });
    const result = await fetchPlaylist(id, "test", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(201);
    expect(result.videos).toHaveLength(5000);
    expect(result.videos.at(-1)).toMatchObject({id:"item4999",videoId:"v4999",position:5000});
    expect(playlistStats(result, 2).adjusted).toBe(300000);
  });
  it.each([[403,"quotaExceeded","quota"],[400,"keyInvalid","credentials"],[403,"API_KEY_SERVICE_BLOCKED","credentials"],
    [403,"playlistItemsNotAccessible","private"],[404,"playlistNotFound","missing"],[400,"playlistOperationUnsupported","unsupported"],
    [429,"rateLimitExceeded","limited"],[503,"backendError","upstream"]] as const)("maps %s %s", async (status,reason,code) => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ error: { details: [{reason}], message: "internal detail" } }, {status}));
    await expect(fetchPlaylist(id, "test", fetcher)).rejects.toMatchObject({code});
  });
  it("maps missing metadata, malformed successful responses and network failures", async () => {
    await expect(fetchPlaylist(id,"test",mockFetch(() => ({items:[]})))).rejects.toMatchObject({code:"missing"});
    await expect(fetchPlaylist(id,"test",mockFetch(() => ({})))).rejects.toMatchObject({code:"upstream"});
    await expect(fetchPlaylist(id,"test",vi.fn().mockRejectedValue(new Error("upstream")))).rejects.toMatchObject({code:"network"});
    const fetcher = vi.fn();
    await expect(fetchPlaylist(id,"",fetcher)).rejects.toMatchObject({code:"credentials"});
    expect(fetcher).not.toHaveBeenCalled();
  });
});
describe("quota protection", () => {
  it("shares concurrent work and expires successful results", async () => {
    let now = 0;
    const loader = vi.fn().mockResolvedValue(DEMO_PLAYLIST);
    const store = createLookupStore(loader, () => now);
    await Promise.all([store.lookup(id,"a"),store.lookup(id,"b")]);
    await store.lookup(id,"a");
    expect(loader).toHaveBeenCalledTimes(1);
    now += 600001;
    await store.lookup(id,"a");
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it("allows transient failures to be retried and cools down after quota exhaustion", async () => {
    let now = 0;
    const loader = vi.fn().mockRejectedValueOnce(new LookupError("network")).mockRejectedValueOnce(new LookupError("quota")).mockResolvedValue(DEMO_PLAYLIST);
    const store = createLookupStore(loader, () => now);
    await expect(store.lookup(id,"a")).rejects.toMatchObject({code:"network"});
    await expect(store.lookup(id,"a")).rejects.toMatchObject({code:"quota"});
    await expect(store.lookup("another","b")).rejects.toMatchObject({code:"quota"});
    now += 60001;
    expect(await store.lookup(id,"a")).toBe(DEMO_PLAYLIST);
    expect(loader).toHaveBeenCalledTimes(3);
  });
  it("limits distinct uncached lookups and resets the window", async () => {
    let now = 0;
    const store = createLookupStore(vi.fn().mockResolvedValue(DEMO_PLAYLIST), () => now);
    for (let i = 0; i < 8; i++) await store.lookup(String(i),"a");
    await expect(store.lookup("9","a")).rejects.toMatchObject({code:"limited"});
    now += 60000;
    expect(await store.lookup("9","a")).toBe(DEMO_PLAYLIST);
  });
});
