"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { VideoList } from "@/components/calculator/video-list";
import { playlistStats } from "@/lib/duration";
import { parseSpeed } from "@/lib/playback";
import { defaultSettings, localToday, scheduleStudy, type PlanSettings } from "@/lib/study-plan";
import { indexVideos, toggleVideo } from "@/lib/video-selection";
import { PlanSettingsForm } from "./plan-settings";
import { ScheduleView } from "./schedule-view";
import { useStudySource } from "./study-source";

import { remainingSelection } from "@/lib/progress";

function SpeedField({ speed, onChange }: { speed: number; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const textValue = draft ?? String(speed);
  const value = parseSpeed(textValue);
  return <label className="plan-speed">Playback speed
    <input aria-invalid={value === null} type="number" className="calc-field" min=".25" max="4" step=".01" value={textValue}
      onChange={event => {
        const text = event.target.value;
        setDraft(text);
        const next = parseSpeed(text);
        if (next !== null) onChange(next);
      }} onBlur={() => setDraft(null)}/>
    {value === null && <span>Choose 0.25–4×. Currently using {speed}×.</span>}
  </label>;
}

export function Planner() {
  const { playlist, selected, setSelected, overrides, updateOverride, speed, setSpeed, record, ready, restoring, restoreError,
    notice, plannerSettings, setPlannerSettings, toggleTarget } = useStudySource();
  const [today, setToday] = useState("");
  const [remainingOnly, setRemainingOnly] = useState(false);
  const settings = ready && today ? plannerSettings ?? defaultSettings(today) : null;
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    setToday(localToday(new Date()));
    setRemainingOnly(new URLSearchParams(window.location.search).get("remaining") === "1");
  }, []);
  const rows = useMemo(() => indexVideos(playlist?.videos ?? []), [playlist]);
  const lessons = useMemo(() => rows.filter(row => selected.has(row.video.id))
    .map(({video, position}) => ({...video, position})), [rows, selected]);
  const stats = useMemo(() => playlist && playlistStats(playlist, speed, selected, overrides), [playlist, speed, selected, overrides]);
  const result = useMemo(() => {
    if (!settings || dirty) return null;
    try {
      if (!remainingOnly) return { plan: scheduleStudy(lessons, speed, overrides, settings) };
      const { remaining, offsets } = remainingSelection(lessons, record?.progress ?? {});
      if (lessons.length && !remaining.length) return { error: "You’ve completed all selected videos." };
      const remainingSettings = { ...settings, start: settings.start < today ? today : settings.start };
      return { plan: scheduleStudy(remaining, speed, overrides, remainingSettings, offsets) };
    }
    catch (error) { return { error: error instanceof Error ? error.message : "Unable to schedule the selection." }; }
  }, [settings, dirty, lessons, speed, overrides, remainingOnly, record?.progress, today]);
  function apply(next: PlanSettings) {
    setPlannerSettings(next);
    setDirty(false);
  }
  return <div className="plan-shell">
    <header className="plan-intro"><h1>Study planner</h1>
      {playlist && <p>{playlist.title} · {selected.size} selected {selected.size === 1 ? "video" : "videos"}
        {playlist.source === "demo" && <span className="count-pill">Demo playlist</span>}</p>}
    </header>
    {notice && <p className="lookup-note" role="status">{notice}</p>}
    {restoreError && <p className="form-error" role="alert">{restoreError}</p>}
    {restoring && <p role="status">Reopening your last playlist…</p>}
    {playlist && stats ? <>
      <label className="inline-check remaining-toggle no-print"><input type="checkbox" checked={remainingOnly}
        onChange={event => setRemainingOnly(event.target.checked)}/>Plan remaining selected content</label>
      <details className="panel plan-selection no-print"><summary>Videos and playback speed</summary>
        <div className="plan-toolbar"><SpeedField speed={speed} onChange={setSpeed}/><Link className="text-link" href="/">Open calculator</Link></div>
        <VideoList playlist={playlist} entries={rows} selected={selected} onSelection={setSelected}
          onToggle={id => setSelected(previous => toggleVideo(previous, id))} speed={speed} overrides={overrides}
          onOverride={updateOverride} cumulative={stats.cumulative} format="clock"/>
      </details>
      {settings ? <div className="plan-layout">
        <PlanSettingsForm initial={settings} onDirty={() => setDirty(true)} onApply={apply}/>
        {result?.plan ? <ScheduleView plan={result.plan} settings={settings} activity={record?.activity} onTarget={toggleTarget}/> :
          <div className="panel plan-card" role="status">{result?.error ?? "Regenerate the schedule to apply your changes."}</div>}
      </div> : <p role="status">Loading planner preferences…</p>}
    </> : <p>Choose a playlist in the <Link href="/" className="text-link">calculator</Link> to build a schedule.</p>}
  </div>;
}
