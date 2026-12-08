"use client";

import { useMemo, useState } from "react";
import { useStudySource } from "@/components/planner/study-source";
import { compareDurations, duration, type playlistStats } from "@/lib/duration";
import { COMPARISON_SPEEDS } from "@/lib/playback";
import { activitySeries, cumulativeSeries, playlistMetadata } from "@/lib/playlist-analytics";
import { remainingSelection, summarizeProgress } from "@/lib/progress";
import { defaultSettings, localToday, scheduleStudy } from "@/lib/study-plan";
import type { IndexedVideo } from "@/lib/video-selection";
import { DataChart } from "./data-chart";
import { WorkloadChart } from "./workload-chart";

const videoCount = [{ key: "count", label: "Videos" }];

export function PlaylistAnalytics({ entries, stats }: { entries: readonly IndexedVideo[]; stats: ReturnType<typeof playlistStats> }) {
  const { selected, speed, overrides, record, plannerSettings } = useStudySource();
  const [monthChoice, setMonth] = useState("");
  const today = localToday(new Date());
  const rows = useMemo(() => entries.filter(row => selected.has(row.video.id)), [entries, selected]);
  const videos = useMemo(() => rows.map(({ video, position }) => ({ ...video, position })), [rows]);
  const metadata = useMemo(() => playlistMetadata(rows), [rows]);
  const cumulative = useMemo(() => cumulativeSeries(rows, stats.cumulative), [rows, stats.cumulative]);
  const speeds = useMemo(() => [...new Set([...COMPARISON_SPEEDS, speed])].sort((a, b) => a - b), [speed]);
  const bySpeed = useMemo(() => compareDurations(videos, selected, speeds, overrides)
    .map(point => ({ ...point, label: `${point.speed}×` })), [videos, selected, speeds, overrides]);
  const progress = useMemo(() => summarizeProgress(videos, record?.progress ?? {}, speed, overrides), [videos, record?.progress, speed, overrides]);
  const activity = useMemo(() => activitySeries(record?.activity ?? {}, today), [record?.activity, today]);
  const workload = useMemo(() => {
    const { remaining, offsets } = remainingSelection(videos, record?.progress ?? {});
    if (!videos.length) return { message: "Select videos to estimate a workload." };
    if (!remaining.length) return { message: "All selected videos are complete." };
    const settings = plannerSettings ?? defaultSettings(today);
    try { return { plan: scheduleStudy(remaining, speed, overrides, { ...settings, start: settings.start < today ? today : settings.start }, offsets) }; }
    catch (error) { return { message: error instanceof Error ? error.message : "The workload could not be estimated." }; }
  }, [videos, record?.progress, plannerSettings, today, speed, overrides]);
  const months = useMemo(() => [...new Set(workload.plan?.days.map(day => day.date.slice(0, 7)))], [workload]);
  const month = months.includes(monthChoice) ? monthChoice : months[0];
  const monthDays = useMemo(() => workload.plan?.days.filter(day => day.date.startsWith(month)) ?? [], [workload, month]);
  const summary = [["Mean", stats.average], ["Median", stats.median], ["Minimum", stats.shortest], ["Maximum", stats.longest]] as const;
  const showTime = (value: number | null) => value === null ? "Unavailable" : duration(value);

  return <div className="analytics-content">
    <div>
      <p className="calc-note">{stats.known} of {stats.count} selected entries have a known duration.</p>
      <dl className="progress-grid">{summary.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{showTime(value)}</dd></div>)}</dl>
    </div>
    <div className="analytics-grid">
      <DataChart title="Video duration distribution" data={stats.known ? metadata.bands : []} series={videoCount} unit="count"
        rowLabel="Duration range" empty="Durations are unavailable for this selection."/>
      <DataChart title="Cumulative playlist duration" data={cumulative} x={{ key: "position" }} rowLabel="Playlist position"
        line series={[{ key: "original", label: "Original" }, { key: "adjusted", label: "At selected speeds" }]}
        note="Only entries with known durations contribute. Large playlists show up to 120 points, including the total."/>
      <DataChart title="Playback speed and viewing time" data={stats.known ? bySpeed : []} line x={{ key: "speed", suffix: "×" }}
        rowLabel="Playlist speed" series={[{ key: "seconds", label: "Viewing time" }]}
        note={`Selected speed ${speed}× gives ${stats.known ? duration(stats.adjusted) : "an unavailable viewing estimate"}. Individual overrides apply at every speed.`}/>
      <DataChart title="Watched and unwatched duration" data={stats.known ? [
        { label: "Watched", seconds: progress.watched }, { label: "Unwatched", seconds: progress.remaining },
      ] : []} series={[{ key: "seconds", label: "Known duration" }]} note={stats.known ?
        `Source video time includes partial progress. Remaining viewing time at selected speeds is ${duration(progress.adjusted)}.` : undefined}/>
      <DataChart title="Publication dates by year" data={metadata.years} series={videoCount} unit="count" rowLabel="Year"
        note={`${metadata.dated} of ${stats.count} selected entries have a public publication date.`}/>
      <DataChart title="Daily learning activity" data={activity} series={[{ key: "seconds", label: "Source time logged" }]}
        extra={[{ key: "videos", label: "Videos completed" }, { key: "target", label: "Study target" }]} rowLabel="Date"
        note="Last 30 days of manual activity for this playlist, across all its videos."
        empty="No activity was recorded in the last 30 days."/>
      <div>
        {monthDays.length ? <>
          <WorkloadChart days={monthDays}/>
          {months.length > 1 && <label className="analytics-month">Workload month<select className="calc-field" value={month}
            onChange={event => setMonth(event.target.value)}>{months.map(value => <option key={value}>{value}</option>)}</select></label>}
          <p className="calc-note">Estimated from unfinished selected videos and your study planner settings.</p>
        </> : <DataChart title="Daily study workload" data={[]} series={[]} empty={workload.message}/>}
      </div>
      <div>
        <DataChart title="Most viewed videos" data={metadata.ranked.flatMap(({ position, views, video }) => {
          const count = Number(views);
          return Number.isFinite(count) ? [{ label: `#${position}`, count, title: video.title, exact: views.toLocaleString() }] : [];
        })} series={[{ key: "count", label: "Approximate views" }]} unit="views" rowLabel="Playlist position"
          extra={[{ key: "title", label: "Video" }, { key: "exact", label: "Reported views" }]}
          note={`${metadata.viewsKnown} distinct selected videos have a reported view count. Up to 10 are shown.`}/>
        {metadata.ranked.length > 0 && <ol className="analytics-ranked calc-note">{metadata.ranked.map(({ video, views }) =>
          <li key={video.id}>{video.title} <span>· {views.toLocaleString()} views</span></li>)}</ol>}
      </div>
    </div>
  </div>;
}
