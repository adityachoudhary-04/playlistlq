import { describe, expect, it } from "vitest";
import { defaultSettings, dateLabel, localToday, ordinal, scheduleStudy, weekday, type PlanSettings } from "../src/lib/study-plan";
import type { Lesson } from "../src/types/playlist";

const monday = "2026-01-05";
const settings = (changes: Partial<PlanSettings> = {}): PlanSettings => ({ ...defaultSettings(monday), pause: 0, ...changes });
function lesson(id: string, seconds: number | null): Lesson {
  return { id, title: id, durationSeconds: seconds, videoId: "shared" };
}
function plan(videos: Lesson[], config: Partial<PlanSettings> = {}, speed = 1, overrides = new Map<string, number>()) {
  return scheduleStudy(videos, speed, overrides, settings(config));
}

describe("daily planning", () => {
  it("fits one hundred hours into fifty two-hour weekdays", () => {
    const result = plan([lesson("course", 360000)]);
    expect(result.days).toHaveLength(50);
    expect(result.days.at(-1)?.date).toBe("2026-03-13");
    expect(result.total).toBe(360000);
    for (const [index, day] of result.days.entries()) {
      expect([1,2,3,4,5]).toContain(weekday(ordinal(day.date)!));
      expect(day.total).toBe(7200);
      expect(day.segments).toMatchObject([{id:"course", from:index*7200, to:(index+1)*7200, complete:index===49}]);
    }
  });
  it("keeps original item positions and overrides separate for repeated videos", () => {
    const result = plan([{...lesson("first",7200),position:7}, {...lesson("repeat",7200),position:9}],
      {budget:60}, 2, new Map([["repeat",4]]));
    expect(result.watch).toBe(5400);
    expect(result.days.flatMap(day => day.segments).map(s => [s.id,s.position,s.watch])).toEqual([["first",7,3600],["repeat",9,1800]]);
  });
  it("accounts for all learning activities, with no trailing break", () => {
    const result = plan([lesson("course",3600)], {budget:120, notes:15, practice:30, revision:15, frequency:50, pause:10});
    expect(result.days[0]).toMatchObject({watch:3000, notes:750, practice:1500, revision:750, breaks:600, total:6600});
    expect(result.days[1]).toMatchObject({watch:600, breaks:0, total:1200});
    expect(result.total).toBe(7800);
  });
  it("can stop at a break boundary when there is too little time to resume", () => {
    const result = plan([lesson("course",3601)], {budget:55,frequency:50,pause:10});
    expect(result.days.map(day => day.total)).toEqual([3000,601]);
  });
  it("counts a break only when work resumes in the same session", () => {
    expect(plan([lesson("course",3001)],{frequency:50,pause:10}).total).toBe(3601);
    expect(plan([lesson("course",3000)],{frequency:50,pause:10}).total).toBe(3000);
  });
  it("retains zero-duration occurrences including at the end of a full day", () => {
    const result = plan([lesson("a",7200),lesson("b",0),lesson("c",1)]);
    expect(result.days[0].segments.map(s => s.id)).toEqual(["a","b"]);
    expect(plan([lesson("zero",0)]).days[0]).toMatchObject({total:0,segments:[{complete:true,to:0}]});
  });
  it("conserves every fractional segment across a large mixed-speed selection", () => {
    const videos = Array.from({length:2200}, (_,i) => lesson("item-"+i, (i*89 % 4500) + i%3 / 7));
    const overrides = new Map(videos.filter((_,i)=>i%4===0).map(v=>[v.id,2.73]));
    const result = plan(videos,{budget:180,frequency:37,pause:7,notes:7,practice:9,revision:3},1.37,overrides);
    const ends = new Map<string,number>();
    const completed: string[] = [];
    let watched = 0;
    for (const day of result.days) {
      expect(day.total).toBeLessThanOrEqual(10800 + 1e-7);
      for (const segment of day.segments) {
        expect(segment.from).toBe(ends.get(segment.id) ?? 0);
        expect(segment.to).toBeGreaterThanOrEqual(segment.from);
        expect(segment.watch).toBeCloseTo((segment.to-segment.from)/(overrides.get(segment.id) ?? 1.37),9);
        ends.set(segment.id,segment.to);
        watched += segment.watch;
        if (segment.complete) completed.push(segment.id);
      }
    }
    expect(completed).toEqual(videos.map(v=>v.id));
    expect([...ends.values()]).toEqual(videos.map(v=>v.durationSeconds));
    expect(watched).toBeCloseTo(result.watch,6);
  });
});

describe("deadline planning", () => {
  const mode = "deadline";
  it("balances required watching, learning, breaks and weekly totals over eligible dates", () => {
    const result = plan([lesson("a",5400),lesson("b",1800)],{mode,target:"2026-01-12",weekdays:[1],notes:30,frequency:60,pause:10});
    expect(result).toMatchObject({available:2,achievable:true,dailyWatch:3600,dailyTotal:6000,weeklyTotal:6000,videosPerDay:1,total:12000});
    expect(result.days.map(d=>[d.date,d.total])).toEqual([[monday,6000],["2026-01-12",6000]]);
  });
  it("finishes 5,000 fractional-speed entries on the achievable deadline", () => {
    const videos = Array.from({ length: 5000 }, (_, i) => lesson("row-" + i, 1020));
    const target = "2026-03-19";
    const result = plan(videos, { start: "2026-01-01", target, mode, weekends: true, budget: 1440, frequency: 1440, pause: 0 }, 1.11);
    expect(result.achievable).toBe(true);
    expect(result.days.at(-1)?.date).toBe(target);
    expect(result.days.flatMap(d => d.segments).filter(s => s.complete)).toHaveLength(5000);
  });
  it("reports an impossible deadline and keeps every segment in a feasible alternative", () => {
    const result = plan([lesson("long",18000)],{mode,target:monday});
    expect(result).toMatchObject({achievable:false,available:1,dailyWatch:18000,dailyTotal:18000,weeklyTotal:18000});
    expect(result.days.map(d=>d.watch)).toEqual([7200,7200,3600]);
    expect(result.days.at(-1)?.date).toBe("2026-01-07");
  });
  it("finishes on the exact deadline across thousands of fractional-speed splits", () => {
    const target = dateLabel(ordinal(monday)! + 1624);
    const result = plan([lesson("long",3600000)], {mode,target,weekends:true}, 1.37);
    expect(result.achievable).toBe(true);
    expect(result.days).toHaveLength(1625);
    expect(result.days.at(-1)).toMatchObject({date:target,segments:[{complete:true,to:3600000}]});
  });
  it("handles zero eligible dates in the window and the weekend switch", () => {
    const config = {mode:"deadline" as const,start:"2026-01-10",target:"2026-01-11"};
    expect(plan([lesson("a",100)],config)).toMatchObject({achievable:false,available:0,dailyTotal:null,days:[{date:"2026-01-12"}]});
    expect(plan([lesson("a",100)],{...config,weekends:true})).toMatchObject({achievable:true,available:2,days:[{watch:50},{watch:50}]});
  });
});

describe("calendar and validation", () => {
  it("uses local civil dates across leap days and daylight-saving transitions", () => {
    expect(ordinal("2026-02-29")).toBeNull();
    expect(dateLabel(ordinal("2024-02-28")!+1)).toBe("2024-02-29");
    expect(localToday(new Date(2026,2,8,23,30))).toBe("2026-03-08");
    expect(plan([lesson("a",3*7200)],{start:"2026-03-07",weekends:true}).days.map(d=>d.date))
      .toEqual(["2026-03-07","2026-03-08","2026-03-09"]);
  });
  it.each<Partial<PlanSettings>>([{weekdays:[]},{weekdays:[0,6],weekends:false},{budget:0},{frequency:0},{notes:-1},
    {start:"invalid"},{mode:"deadline",target:"2026-02-30"},{mode:"deadline",target:"2026-01-04"},
    {mode:"deadline",target:"2050-01-01"}])("rejects invalid configuration %o", config=>{
    expect(()=>plan([lesson("a",1)],config)).toThrow();
  });
  it("explains missing inputs, unavailable durations and invalid speeds", () => {
    expect(()=>plan([])).toThrow(/Select/);
    expect(()=>plan([lesson("private",null),lesson("timed",300)])).toThrow(/private/);
    expect(()=>plan([lesson("a",5)],{},0)).toThrow(/speed/);
    expect(()=>plan([lesson("a",5)],{},1,new Map([["a",Infinity]]))).toThrow(/override/);
  });
  it("terminates an excessive workload without returning an incomplete plan",()=>{
    expect(()=>plan([lesson("a",1e12)],{budget:1,weekdays:[1]})).toThrow(/ten-year/);
  });
});
