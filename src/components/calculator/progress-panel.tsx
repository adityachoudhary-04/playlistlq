"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useStudySource } from "@/components/planner/study-source";
import { duration, timestamp, type DurationFormat } from "@/lib/duration";
import { remainingSelection, resumeVideo, savedSeconds, studyStreak, summarizeProgress } from "@/lib/progress";
import { defaultSettings, localToday, scheduleStudy } from "@/lib/study-plan";
import type { Playlist } from "@/types/playlist";

import type { SavedPlaylist } from "@/lib/progress-store";

const noProgress: SavedPlaylist["progress"] = {};

export function ProgressPanel({ playlist, format }: { playlist: Playlist; format: DurationFormat }) {
  const { record, speed, overrides, plannerSettings, resetProgress } = useStudySource();
  const [today, setToday] = useState("");
  useEffect(() => {
    const update = () => setToday(localToday(new Date()));
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);
  const progress = record?.progress ?? noProgress;
  const summary = useMemo(() => summarizeProgress(playlist.videos, progress, speed, overrides), [playlist.videos, progress, speed, overrides]);
  const next = resumeVideo(playlist.videos, record);
  const resume = next ? savedSeconds(next, progress[next.id]) : 0;
  const estimate = useMemo(() => {
    if (!summary.left) return "Complete";
    if (!today || summary.unknown) return "Unavailable";
    const settings = plannerSettings ?? defaultSettings(today);
    const { remaining, offsets } = remainingSelection(playlist.videos, progress);
    try {
      const schedule = scheduleStudy(remaining, speed, overrides, { ...settings, mode: "daily", start: today }, offsets);
      return schedule.days.at(-1)?.date ?? "Unavailable";
    } catch { return "Unavailable"; }
  }, [today, summary, plannerSettings, playlist.videos, progress, speed, overrides]);
  const time = (value: number) => duration(value, format);
  const percentage = (value: number | null) => value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: 1 }) + "%";
  const activities = Object.entries(record?.activity ?? {}).filter(([, day]) => day.target || day.videos || day.seconds)
    .sort(([a], [b]) => b.localeCompare(a)).slice(0, 7);
  const days = today ? studyStreak(record?.activity ?? {}, today) : 0;
  const position = next ? next.position ?? playlist.videos.indexOf(next) + 1 : null;
  const href = next?.videoId && playlist.source === "youtube"
    ? "https://www.youtube.com/watch?" + new URLSearchParams({ v: next.videoId, list: playlist.id, index: String(position), t: String(Math.floor(resume)) })
    : null;
  return <section className="panel progress-panel" aria-labelledby="progress-title">
    <h3 id="progress-title">Playlist progress</h3>
    <p className="calc-note">PlaylistIQ saves manual updates and embedded player progress on this device.</p>
    <div className="progress-actions">
      {href && <a className="button button-outline button-compact" href={href} target="_blank" rel="noreferrer">Resume video {position} at {timestamp(resume)}</a>}
      {next && !href && <span className="calc-note">Next video {position} at {timestamp(resume)}</span>}
      <Link className="text-link" href="/planner?remaining=1">Plan remaining selection</Link>
    </div>
    <dl className="progress-grid" aria-live="polite">
      {[
        ["By video count", percentage(summary.byCount)], ["By known duration", percentage(summary.byTime)],
        ["Videos completed", String(summary.completed)], ["Videos remaining", String(summary.left)],
        ["Watched duration", time(summary.watched)], ["Remaining duration", time(summary.remaining)],
        ["At playback speeds", time(summary.adjusted)], ["Estimated finish", estimate],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {summary.unknown > 0 && <p className="calc-note">{summary.unknown} unfinished videos have unknown durations and are excluded from time totals.</p>}
    <p className="calc-note">The finish estimate uses your daily planner budget and study days from today for this playlist.</p>
    <details className="activity">
      <summary>Daily learning activity · {days} {days === 1 ? "day" : "days"} in your streak</summary>
      {activities.length ? <ul>{activities.map(([date, day]) => <li key={date}>
        <time dateTime={date}>{date}</time> · {time(day.seconds)} logged · {day.videos} completed{day.target ? " · Study target completed" : ""}
      </li>)}</ul> : <p className="calc-note">Save progress or complete a daily target to start your activity log.</p>}
    </details>
    {record && (Object.keys(progress).length > 0 || Object.keys(record.activity).length > 0) &&
      <Button variant="outline" size="compact" onClick={() => {
        if (window.confirm("Reset this playlist’s saved watch progress and learning activity?")) resetProgress();
      }}>Reset progress</Button>}
  </section>;
}
