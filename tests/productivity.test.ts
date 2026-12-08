import { describe, it, expect } from "vitest";
import { comparisonUrl, readComparison, appendSelection, calendarFile, csv, elapsedMs, focusPhase, readShare, requiredSpeed, scheduleCsv, shareUrl, videoCsv } from "../src/lib/productivity";
import { emptyLibrary, exportProgress, importProgress, newRecord } from "../src/lib/progress-store";
import { defaultSettings, scheduleStudy } from "../src/lib/study-plan";
import { playerProgress } from "../src/services/iframe-player";
const id = "PLExamplePlaylist";
const item = {id:"row",videoId:"YTvideo",title:'=SUM(1,2) "a"',durationSeconds:600};
const collection = {id:"course",name:"Exam prep",speed:1.5,items:[]};
describe("productivity",() => {
  it("calculates uniform speed and rejects invalid budgets",() => {
    expect(requiredSpeed(7200,60)).toBe(2); expect(requiredSpeed(10,0)).toBeNull(); expect(requiredSpeed(0,20)).toBe(0);
  });
  it("derives clocks from wall time across pauses and entire hidden cycles",() => {
    expect(elapsedMs(500,1000,4500)).toBe(4000); expect(elapsedMs(4000,null,9999)).toBe(4000);
    expect(focusPhase(8500,3000,1000)).toEqual({label:"Focus",left:2500});
    expect(focusPhase(7000,3000,1000)).toEqual({label:"Break",left:1000});
  });
  it("round trips supported share fields including empty selections and rejects private fields",() => {
    const data = {playlist:id,speed:1.25,selected:[],overrides:{row:2}};
    const url = new URL(shareUrl("https://example.test",data));
    expect(readShare(url.hash)).toEqual(data); expect(url.search).toBe("");
    expect(() => shareUrl(url.origin,{...data,notes:"private"} as typeof data)).toThrow();
    expect(readShare("#plan=%7B")).toBeNull(); expect(readShare("#anchor")).toBeUndefined();
  });
  it("round trips multi-playlist selections in addition order",() => {
    const entry={playlist:id,speed:2,overrides:{row:1.25},selected:["row"]};
    const data={playlists:[entry,{...entry,playlist:"PLSecondPlaylist",selected:[]}],speed:2,includeDuplicates:false};
    expect(readComparison(new URL(comparisonUrl("https://example.test",data)).hash)).toEqual(data);
    expect(() => comparisonUrl("https://example.test",{...data,playlists:[entry,entry]})).toThrow();
  });
  it("keeps opaque occurrence IDs across shared links, collections, progress and backups", () => {
    const row = "occurrence.with-padding=";
    const shared = {playlist:id,speed:1.5,selected:[row],overrides:{[row]:2}};
    expect(readShare(new URL(shareUrl("https://example.test", shared)).hash)).toEqual(shared);
    const saved = { ...newRecord(id, 1), ...shared, resume:row, progress:{[row]:{done:false,seconds:5}} };
    const added = appendSelection(collection, id, [{...item, id:row}]).collection;
    const restored = importProgress(exportProgress({...emptyLibrary(), records:{[id]:saved}, collections:[added]}));
    expect(restored?.records[id].progress[row].seconds).toBe(5);
    expect(restored?.collections[0].items[0].item).toBe(row);
  });
  it("escapes formula prefixes, quotes and cells with embedded newlines",() => {
    expect(csv([["  =1",'+1','-2','@x','\tx','a,"b"\nc',null,0]])).toContain('"\'  =1","\'+1","\'-2","\'@x","\'\tx","a,""b""\nc","","0"');
    expect(videoCsv([item],2,new Map([["row",4]]))).toContain('"600","4","150"');
  });
  it("exports source ranges and folded all-day calendar events across the year boundary",() => {
    const plan = scheduleStudy([{...item,title:"漢".repeat(80) + ",;\n"}],1,new Map(),defaultSettings("2026-12-31"));
    expect(scheduleCsv(plan)).toContain('"0","600","600"');
    const file = calendarFile(plan,"stable",new Date("2026-12-01T00:00:00Z"));
    expect(file).toContain("DTEND;VALUE=DATE:20270101"); expect(file).toContain("\\,\\;\\n");
    expect(file.split("\r\n").every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("preserves collection order and filters repeated IDs and occurrences",() => {
    const first = appendSelection(collection,id,[item]);
    const second = appendSelection(first.collection,"PLSecondPlaylist",[item,{...item,id:"z",videoId:"other"}]);
    expect(second.duplicates).toBe(1); expect(second.collection.items.map(v => v.item)).toEqual(["row","z"]);
    expect(appendSelection(second.collection,id,[item]).duplicates).toBe(1);
  });
  it("migrates previous backups and validates collection bookmarks and private notes",() => {
    const library = emptyLibrary();
    library.collections = [appendSelection(collection,id,[item]).collection];
    library.records[id] = {...newRecord(id,0),annotations:{row:{note:"review",stamps:[12]}}};
    const backup = exportProgress(library);
    expect(importProgress(backup)).toEqual(library); expect(backup).not.toContain(item.title);
    expect(importProgress(backup.replace('"stamps":[12]','"stamps":[-1]'))).toBeNull();
    expect(importProgress(backup.replace('"done":false','"done":"yes"'))).toBeNull();
    expect(importProgress('{"version":1,"records":{},"speed":1}')).toMatchObject({collections:[]});
  });
  it("uses paused and ended player events and clamps positions to known duration",() => {
    expect(playerProgress(2,50,90)).toEqual({action:"partial",seconds:50});
    expect(playerProgress(2,110,90)?.seconds).toBe(90); expect(playerProgress(2,5,null)).toBeNull();
    expect(playerProgress(3,12,100)).toBeNull(); expect(playerProgress(0,0,null)?.action).toBe("watch");
  });
});
