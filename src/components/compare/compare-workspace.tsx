"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useStudySource } from "@/components/planner/study-source";
import { ScheduleView } from "@/components/planner/schedule-view";
import { Button } from "@/components/ui/button";
import { DEMO_PLAYLIST } from "@/constants/demo";
import { duration, knownDuration } from "@/lib/duration";
import { combinePlaylists, comparePlaylist, findSharedVideos, selectPlaylist } from "@/lib/playlist-analytics";
import { comparisonUrl, readComparison, type SharedComparison } from "@/lib/productivity";
import { PRESET_SPEEDS } from "@/lib/playback";
import { defaultSettings, localToday, scheduleStudy, type PlanSettings } from "@/lib/study-plan";
import { loadPlaylist, PlaylistLookupError } from "@/services/client-playlist";
import { playlistInput } from "@/services/playlist";
import type { Playlist } from "@/types/playlist";

const DataChart = dynamic(() => import("@/components/analytics/data-chart").then(module => module.DataChart), {
  ssr: false, loading: () => <p role="status" className="calc-note">Loading comparison chart…</p>,
});
const MAX_PLAYLISTS = 8;
const unavailable = "Unavailable";
const formatTime = (seconds: number | null) => seconds === null ? unavailable : duration(seconds, "clock");
const isoDay = (time: number) => new Date(time).toISOString().split("T")[0];

function PlaylistTitle({ playlist }: { playlist: Playlist }) {
  return playlist.source === "youtube" ? <a className="text-link" href={`https://www.youtube.com/playlist?list=${encodeURIComponent(playlist.id)}`}>
    {playlist.title}</a> : <>{playlist.title} <span className="calc-note">(sample)</span></>;
}

type Comparison = ReturnType<typeof comparePlaylist>;

function ComparisonCard({ playlist, result, shared }: { playlist: Playlist; result: Comparison; shared: number }) {
  const { stats, metadata, studyDays } = result;
  const extreme = (row: typeof metadata.shortest) => row ? `${formatTime(row.seconds)} · ${row.video.title}` : unavailable;
  const dates = metadata.firstDate !== null && metadata.lastDate !== null ?
    [isoDay(metadata.firstDate), isoDay(metadata.lastDate)].filter((value, index, all) => all.indexOf(value) === index).join(" to ") : unavailable;
  return <article className="compare-card">
    <h3><PlaylistTitle playlist={playlist}/></h3>
    <dl>{[
      ["Selected entries", `${stats.count} of ${playlist.videos.length}`],
      ["Available videos", `${metadata.available} of ${stats.count}`],
      ["Known total duration", stats.known ? formatTime(stats.total) : unavailable],
      ["Durations reported", `${stats.known} of ${stats.count}`],
      ["Mean duration", formatTime(stats.average)],
      ["Median duration", formatTime(stats.median)],
      ["Shortest video", extreme(metadata.shortest)],
      ["Longest video", extreme(metadata.longest)],
      ["Publication date range", dates],
      ["Publication dates reported", `${metadata.dated} of ${stats.count}`],
      ["Videos with view counts", metadata.viewsKnown.toLocaleString()],
      ["Reported views total", metadata.viewsKnown ? metadata.totalViews.toLocaleString() : unavailable],
      ["Average reported views", metadata.averageViews?.toLocaleString() ?? unavailable],
      ["Peak reported views", metadata.ranked[0]?.views.toLocaleString() ?? unavailable],
      ["At selected playback speeds", stats.known ? formatTime(stats.adjusted) : unavailable],
      ["Estimated study days", studyDays ?? unavailable],
      ["Shared video IDs", shared],
    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </article>;
}

function CombinedSchedule({ combined, speed, settings }: {
  combined: ReturnType<typeof combinePlaylists>; speed: number; settings: PlanSettings;
}) {
  const [open, setOpen] = useState(false);
  const [knownOnly, setKnownOnly] = useState(false);
  const unknown = combined.videos.length - combined.known;
  const result = useMemo(() => {
    if (!open || (unknown && !knownOnly)) return null;
    const videos = unknown ? combined.videos.filter(video => knownDuration(video.durationSeconds) !== null) : combined.videos;
    try { return { plan: scheduleStudy(videos, speed, combined.overrides, settings) }; }
    catch (error) { return { error: error instanceof Error ? error.message : "The combined study schedule could not be generated." }; }
  }, [open, combined, settings, speed, unknown, knownOnly]);
  return <details className="panel compare-schedule" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Combined study schedule</summary>
    {open && <>
      {unknown > 0 && <p className="calc-note">{unknown} selected {unknown === 1 ? "entry has" : "entries have"} an unknown duration.</p>}
      {unknown > 0 && combined.known > 0 && <label className="inline-check no-print">
        <input type="checkbox" checked={knownOnly} onChange={event => setKnownOnly(event.target.checked)}/>Schedule entries with known durations only
      </label>}
      {unknown > 0 && knownOnly && <p className="calc-note">This schedule excludes {unknown} {unknown === 1 ? "entry" : "entries"} with unknown duration.</p>}
      {result?.plan ? <ScheduleView plan={result.plan} settings={settings}/> :
        <p className="calc-note" role="status">{result?.error ?? (combined.known ? "A complete schedule requires every selected duration." : "A schedule needs at least one known duration.")}</p>}
    </>}
  </details>;
}

export function CompareWorkspace() {
  const { comparisonPlaylists: playlists, setComparisonPlaylists, playlist, ready, library, speed, plannerSettings } = useStudySource();
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [today, setToday] = useState("");
  const [chosenSpeed, setChosenSpeed] = useState<number | null>(null);
  const [includeDuplicates, setIncludeDuplicates] = useState(true);
  const request = useRef<AbortController | null>(null);
  const [sharedSettings,setSharedSettings] = useState<SharedComparison | null>(null);
  const [copyFallback,setCopyFallback] = useState("");
  useEffect(() => {
    const incoming = readComparison(location.hash);
    if (incoming === undefined) return;
    if (!incoming) { setError("Invalid shared comparison."); return; }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    async function restore(data: SharedComparison) {
      try {
        const loaded: Playlist[] = [];
        for (const entry of data.playlists) loaded.push(entry.playlist === DEMO_PLAYLIST.id ? DEMO_PLAYLIST : await loadPlaylist(entry.playlist,controller.signal,{reuse:true}));
        if (controller.signal.aborted) return;
        setSharedSettings(data); setChosenSpeed(data.speed); setIncludeDuplicates(data.includeDuplicates); setComparisonPlaylists(loaded);
      } catch { if (!controller.signal.aborted) setError("Could not open the shared comparison. Reload to retry."); }
      finally { if (!controller.signal.aborted) { request.current = null; setLoading(false); } }
    }
    void restore(incoming);
    return () => controller.abort();
  },[setComparisonPlaylists]);
  const rate = chosenSpeed ?? speed;
  const maxReached = playlists.length >= MAX_PLAYLISTS;
  useEffect(() => {
    setToday(localToday(new Date()));
    return () => request.current?.abort();
  }, []);
  const settings = useMemo(() => today ? plannerSettings ?? defaultSettings(today) : null, [today, plannerSettings]);
  const sources = useMemo(() => playlists.map(item => selectPlaylist(item, sharedSettings?.playlists.find(p => p.playlist === item.id) ?? library.records[item.id])), [playlists, library.records, sharedSettings]);
  const totals = useMemo(() => combinePlaylists(sources, rate, includeDuplicates), [sources, rate, includeDuplicates]);
  const shared = useMemo(() => findSharedVideos(sources), [sources]);
  const comparison = useMemo(() => sources.length < 2 ? [] : sources.map(source => ({ playlist: source.playlist, result: comparePlaylist(source, rate, settings) })),
    [sources, rate, settings]);
  const chartData = useMemo(() => comparison.map(({ playlist, result }, index) => ({
    label: `${index + 1}. ${playlist.title}`, total: result.stats.known ? result.stats.total : null,
    adjusted: result.stats.known ? result.stats.adjusted : null, days: result.studyDays,
  })), [comparison]);
  const titles = new Map(playlists.map(item => [item.id, item.title]));
  const speedOptions = [...new Set([...PRESET_SPEEDS, speed, rate])].sort((a, b) => a - b);

  function add(next: Playlist) {
    setComparisonPlaylists(current => current.length >= MAX_PLAYLISTS || current.some(item => item.id === next.id) ? current : [...current, next]);
    setStatus(`Added ${next.title}.`);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || maxReached) return;
    setStatus("");
    setError("");
    const parsed = playlistInput.safeParse(input);
    if (!parsed.success) { setError("Enter a YouTube playlist ID or a YouTube link containing list=."); return; }
    if (playlists.some(item => item.id === parsed.data)) { setError("That playlist is already in this comparison."); return; }
    const loaded = parsed.data === DEMO_PLAYLIST.id ? DEMO_PLAYLIST : playlist?.id === parsed.data ? playlist : null;
    if (loaded) {
      add(loaded);
      setInput("");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const next = await loadPlaylist(parsed.data, controller.signal, { reuse: true });
      if (!controller.signal.aborted) { add(next); setInput(""); }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof PlaylistLookupError ? cause.message : "Could not load the playlist. Check your connection and try again.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const metrics = [
    ["Combined video count", totals.videos.length.toLocaleString()],
    ["Known combined duration", totals.known ? formatTime(totals.total) : unavailable],
    ["Combined adjusted duration", totals.known ? formatTime(totals.adjusted) : unavailable],
    [totals.saved < 0 ? "Combined time added" : "Combined time saved", totals.known ? formatTime(Math.abs(totals.saved)) : unavailable],
  ];

  return <div className="compare-workspace">
    <header className="plan-intro no-print"><h1>Compare playlists</h1>
      <p>Compare viewing time and available YouTube statistics, or plan a study schedule across playlists.</p></header>
    <h1 className="compare-print-only">Combined study schedule</h1>
    <div className="panel compare-panel no-print">
      <form className="compare-inputs" onSubmit={submit}>
        <label>YouTube playlist link or ID<input type="text" maxLength={2048} autoComplete="off" spellCheck={false} className="calc-field" value={input}
          onChange={event => { setInput(event.target.value); setError(""); }} aria-describedby={error ? "compare-error" : undefined}/></label>
        <Button type="submit" disabled={!ready || loading || maxReached}>{loading ? "Adding playlist…" : "Add playlist"}</Button>
      </form>
      <div className="compare-add-controls">
        {playlist && playlist.source !== "demo" && <Button size="compact" variant="outline" disabled={!ready || loading || maxReached || playlists.some(item => item.id === playlist.id)}
          onClick={() => add(playlist)}>Add current playlist</Button>}
        <Button size="compact" variant="outline" disabled={!ready || loading || maxReached || playlists.some(item => item.id === DEMO_PLAYLIST.id)}
          onClick={() => add(DEMO_PLAYLIST)}>Add sample playlist</Button>
        <span className="calc-note">Up to {MAX_PLAYLISTS} playlists.</span>
        <Link className="text-link calc-note" href="/privacy">Privacy and lookup terms</Link>
      </div>
      {error && <p className="form-error" id="compare-error" role="alert">{error}</p>}
      {status && <p className="calc-note" role="status">{status}</p>}
      {playlists.length > 0 && <ul className="compare-list" aria-label="Playlists in added order">{playlists.map(item => <li key={item.id}>
        <span><PlaylistTitle playlist={item}/></span>
        <Button size="compact" variant="outline" aria-label={`Remove ${item.title} from comparison`} onClick={() => {
          setComparisonPlaylists(current => current.filter(playlist => playlist.id !== item.id));
          setStatus(`Removed ${item.title}.`);
        }}>Remove</Button>
      </li>)}</ul>}
    </div>
    {playlists.length > 0 && <div className="compare-content">
      <section className="panel compare-panel no-print"><h2>Multiple playlist calculator</h2>
        <Button size="compact" variant="outline" onClick={async () => {
          try {
            const url = comparisonUrl(location.origin,{speed:rate,includeDuplicates,playlists:sources.map(s => ({
              playlist:s.playlist.id,speed:rate,selected:s.videos.length === s.playlist.videos.length ? undefined : s.videos.map(v=>v.id),overrides:Object.fromEntries(s.overrides)
            }))});
            try { await navigator.clipboard.writeText(url); setCopyFallback(""); setStatus("Comparison link copied."); }
            catch { setCopyFallback(url); }
          } catch (error) { setError(error instanceof Error ? error.message : "Unable to share comparison."); }
        }}>Copy comparison link</Button>{copyFallback && <input aria-label="Comparison link to copy" readOnly value={copyFallback}/>}

        <div className="compare-settings">
          <label>Playback speed<select className="calc-field" value={chosenSpeed ?? "saved"}
            onChange={event => setChosenSpeed(event.target.value === "saved" ? null : Number(event.target.value))}>
            <option value="saved">Calculator speed ({speed}×)</option>
            {speedOptions.map(value => <option key={value} value={value}>{value}×</option>)}
          </select></label>
          <label className="inline-check"><input type="checkbox" checked={includeDuplicates}
            onChange={event => setIncludeDuplicates(event.target.checked)}/>Include videos shared across playlists</label>
        </div>
        <p className="calc-note">Saved selections and per-video speed overrides apply. Excluding shared videos keeps occurrences from the first playlist that contains each video.</p>
        <dl className="progress-grid" aria-live="polite">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <p className="calc-note">{totals.known} of {totals.videos.length} entries have known durations. {totals.removed} shared {totals.removed === 1 ? "entry excluded" : "entries excluded"}.</p>
        <p className="calc-note">Schedules use <Link className="text-link" href="/planner">Study Planner settings</Link>.
          {settings && ` Current daily budget: ${duration(settings.budget * 60)}.`}</p>
      </section>
      {settings && <CombinedSchedule combined={totals} speed={rate} settings={settings}/>}
      {comparison.length >= 2 ? <>
        <section className="panel compare-panel no-print"><h2>Side-by-side comparison</h2>
          <p className="calc-note">Metrics cover each playlist’s saved selection. Study day estimates use the daily budget. View totals and averages use distinct videos with reported counts.</p>
          <div className="compare-grid">{comparison.map(({ playlist, result }) => <ComparisonCard key={playlist.id} playlist={playlist} result={result}
            shared={shared.filter(group => group.occurrences.has(playlist.id)).length}/>)}</div>
        </section>
        <div className="analytics-grid no-print">
          <DataChart title="Original and adjusted viewing time" data={chartData.some(item => item.total !== null) ? chartData : []} rowLabel="Playlist"
            series={[{ key: "total", label: "Known duration" }, { key: "adjusted", label: "At selected speeds" }]}/>
          <DataChart title="Estimated study days by playlist" data={chartData.some(item => item.days !== null) ? chartData : []} rowLabel="Playlist"
            series={[{ key: "days", label: "Study days" }]} unit="count" note="Estimates require a known duration for every selected entry."/>
        </div>
        <SharedVideos shared={shared} titles={titles}/>
      </> : <p className="calc-note no-print">Add another playlist for a side-by-side comparison.</p>}
    </div>}
  </div>;
}

function SharedVideos({ shared, titles }: { shared: ReturnType<typeof findSharedVideos>; titles: ReadonlyMap<string, string> }) {
  const [page, setPage] = useState(0);
  const perPage = 25;
  const last = Math.max(0, Math.ceil(shared.length / perPage) - 1);
  const current = Math.min(page, last);
  return <details className="panel compare-duplicates no-print"><summary>Shared videos ({shared.length})</summary>
    <p className="calc-note">Matches use reported YouTube video IDs in two or more selected playlists.</p>
    {shared.length ? <>
      <ul>{shared.slice(current * perPage, (current + 1) * perPage).map(group => <li key={group.videoId}>
        {group.title} <span className="calc-note">· {[...group.occurrences].map(([id, count]) => `${titles.get(id) ?? id} (${count})`).join(", ")}</span>
      </li>)}</ul>
      {last > 0 && <div className="compare-add-controls">
        <Button size="compact" variant="outline" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
        <span role="status" className="calc-note">Page {current + 1} of {last + 1}</span>
        <Button size="compact" variant="outline" disabled={current === last} onClick={() => setPage(current + 1)}>Next</Button>
      </div>}
    </> : <p className="calc-note">No shared video IDs were found.</p>}
  </details>;
}
