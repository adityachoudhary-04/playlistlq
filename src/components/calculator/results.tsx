"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { CalendarDays, ChevronDown, Clock3, Layers3, Timer, UserRound, Video } from "lucide-react";
import { DAILY_MINUTES } from "@/constants/demo";
import { compareDurations, duration, playlistStats, type DurationFormat } from "@/lib/duration";
import { useStudySource } from "@/components/planner/study-source";
import Link from "next/link";
import { COMPARISON_SPEEDS } from "@/lib/playback";
import { indexVideos, toggleVideo } from "@/lib/video-selection";
import type { Playlist } from "@/types/playlist";
import { usePreference } from "@/hooks/use-preference";
import { CourseCover } from "./cover";
import { PlaybackPanel } from "./playback-panel";
import { CalculatorTools } from "@/components/productivity/calculator-tools";
import { ProgressPanel } from "./progress-panel";
import { VideoList } from "./video-list";

const PlaylistAnalytics = dynamic(() => import("@/components/analytics/playlist-analytics").then(module => module.PlaylistAnalytics), {
  ssr: false, loading: () => <p role="status" className="calc-note">Loading playlist analytics…</p>,
});

export function Results({ playlist }: { playlist: Playlist }) {
  const entries = useMemo(() => indexVideos(playlist.videos), [playlist.videos]);
  const { selected, setSelected, overrides, updateOverride, speed, setSpeed } = useStudySource();
  const [daily, setDaily] = usePreference("playlistiq.daily", DAILY_MINUTES, 30);
  const [format, setFormat] = useState<DurationFormat>("compact");
  const [showAnalytics, setShowAnalytics] = useState(false);
  const stats = useMemo(() => playlistStats(playlist, speed, selected, overrides), [playlist, speed, selected, overrides]);
  const comparison = useMemo(() => compareDurations(playlist.videos, selected, COMPARISON_SPEEDS, overrides), [playlist.videos, selected, overrides]);
  const live = playlist.source === "youtube";
  const link = "https://www.youtube.com/playlist?list=" + encodeURIComponent(playlist.id);
  const hasTime = stats.known > 0 || (stats.count === 0 && (entries.length > 0 || !playlist.totalVideoCount));
  const showDuration = (seconds: number | null) => seconds === null ? "—" : duration(seconds, format);
  const days = Math.ceil(stats.adjusted / (daily * 60));
  const segments = Math.min(28, days);
  const filledSegments = days ? stats.adjusted / (daily * 60) * segments / days : 0;


  return <><div className="result-grid">
    <div className="result-column">
      <section className="panel overview-panel">
        <div className="playlist-info">{!live ? <CourseCover/> : playlist.thumbnail &&
          <a href={link} className="yt-poster" aria-label="Open playlist on YouTube">
            <Image src={playlist.thumbnail} alt="" width={192} height={125} unoptimized/>
          </a>}
          <div className="playlist-copy">
            <p className="eyebrow"><Layers3 size={13}/> {live ? "YouTube playlist" : "Sample playlist"}</p>
            <h3>{live ? <a href={link}>{playlist.title}</a> : playlist.title}</h3>
            <p className="creator"><UserRound size={14}/>{playlist.channelId
              ? <a href={`https://www.youtube.com/channel/${encodeURIComponent(playlist.channelId)}`}>{playlist.creator}</a> : playlist.creator}</p>
            <p className="description">{playlist.description}</p>
          </div>
        </div>
        <div className="duration-settings">
          <h3>Selection statistics</h3>
          <label>Duration format <select className="calc-field" value={format} onChange={event => setFormat(event.target.value as DurationFormat)}>
            <option value="compact">24h 15m</option><option value="clock">24:15:00</option><option value="words">1 day 15 minutes</option>
          </select></label>
        </div>
        <div className="metrics selection-metrics" aria-live="polite">{[
          { Icon: Clock3, label: "Original duration", value: hasTime ? showDuration(stats.total) : "Unavailable" },
          { Icon: Video, label: "Videos selected", value: `${stats.count} of ${playlist.totalVideoCount ?? entries.length}` },
          { Icon: Timer, label: "Average duration", value: showDuration(stats.average) },
          { Icon: Timer, label: "Median duration", value: showDuration(stats.median) },
          { Icon: Timer, label: "Shortest video", value: showDuration(stats.shortest) },
          { Icon: Timer, label: "Longest video", value: showDuration(stats.longest) },
        ].map(({ Icon, label, value }) => <div key={label}><p><Icon size={15}/>{label}</p><strong>{value}</strong></div>)}</div>
        {stats.count === 0 && entries.length > 0 && <p className="lookup-note">Select videos to calculate their viewing time.</p>}
        {live && <p className="lookup-note">{stats.known} of {stats.count} selected entries have a known duration.
          {stats.unavailable > 0 && ` ${stats.unavailable} unavailable ${stats.unavailable === 1 ? "video" : "videos"} excluded.`}
          {stats.excluded > stats.unavailable && ` ${stats.excluded - stats.unavailable} more excluded because their durations are unknown or the streams are live or upcoming.`}
          {playlist.totalVideoCount !== undefined && playlist.totalVideoCount !== entries.length &&
            ` YouTube reports ${playlist.totalVideoCount} total entries and returned ${entries.length}.`}</p>}
      </section>
      <ProgressPanel playlist={playlist} format={format}/>
      <VideoList playlist={playlist} entries={entries} selected={selected} onSelection={setSelected}
        onToggle={id => setSelected(previous => toggleVideo(previous, id))} speed={speed} overrides={overrides}
        onOverride={updateOverride} cumulative={stats.cumulative} format={format}/>
    </div>
    <aside className="result-column">
      <PlaybackPanel speed={speed} onSpeed={setSpeed} stats={stats} format={format} hasTime={hasTime} comparison={comparison}/>
      <section className="panel planner-panel">
        <div className="panel-heading"><div className="group-heading"><CalendarDays/><h3>Study planner</h3></div><span className="count-pill">Preview</span></div>
        <div className="daily-row"><label htmlFor="daily-goal">Daily watch time</label>
          <div className="select-wrap"><select id="daily-goal" value={daily} onChange={event => {
            const choice = DAILY_MINUTES.find(value => value === Number(event.target.value));
            if (choice) setDaily(choice);
          }}>{DAILY_MINUTES.map(minutes => <option value={minutes} key={minutes}>{minutes} min</option>)}</select><ChevronDown size={13}/></div>
        </div>
        <div className="days-estimate" aria-live="polite"><span>Estimated finish</span>
          <strong>{hasTime ? days + (days === 1 ? " day" : " days") : "Unavailable"}</strong>
        </div>
        <div className="days-track" aria-hidden="true">{Array.from({ length: segments }, (_, index) => <i key={index}
          style={{ "--fill": Math.max(0, Math.min(1, filledSegments - index)) * 100 + "%" } as React.CSSProperties}/>)}</div>
        <p className="planner-note">Based on selected videos and their adjusted duration.</p>
        <Link href="/planner" className="text-link">Plan this selection</Link>
      </section>
      <CalculatorTools playlist={playlist} stats={stats}/>
    </aside>
  </div>
  <details className="panel analytics-disclosure" onToggle={event => setShowAnalytics(event.currentTarget.open)}>
    <summary>Playlist analytics</summary>
    {showAnalytics && <PlaylistAnalytics entries={entries} stats={stats}/>}
  </details></>;
}
