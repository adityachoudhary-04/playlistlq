"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useStudySource } from "@/components/planner/study-source";
import { Button } from "@/components/ui/button";
import { duration, type playlistStats } from "@/lib/duration";
import { downloadText, requiredSpeed, shareUrl, videoCsv } from "@/lib/productivity";
import type { Playlist } from "@/types/playlist";
import { Guide } from "./learning-guide";
import { FocusClock } from "./focus-clock";

export function CalculatorTools({ playlist, stats }: {playlist: Playlist; stats: ReturnType<typeof playlistStats>}) {
  const { selected, speed, overrides } = useStudySource();
  const [minutes,setMinutes] = useState("60");
  const [max,setMax] = useState("2");
  const [message,setMessage] = useState("");
  const [fallback,setFallback] = useState("");
  const full = stats.known > 0 && !stats.excluded;
  const rate = full ? requiredSpeed(stats.total, Number(minutes)) : null;
  const total = stats.known ? duration(stats.total,"clock") : "Unavailable";
  const summary = [playlist.title,stats.count + " selected videos",stats.known + " with known durations","Known duration " + total,
    "Viewing time at selected speeds " + (stats.known ? duration(stats.adjusted,"clock") : "Unavailable")].join("\n");
  const videos = useMemo(() => playlist.videos.filter(v => selected.has(v.id)), [playlist.videos, selected]);
  const titles = useMemo(() => videos.slice(0,80).map(v => v.title), [videos]);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setMessage("Copied to clipboard."); setFallback(""); }
    catch { setMessage("Select the text to copy it manually."); setFallback(value); }
  }
  return <><section className="panel study-tools"><h3>Required playback speed</h3>
    <div className="progress-actions"><label>Available watching minutes<input className="calc-field" type="number" min=".01" step="any" value={minutes} onChange={e => setMinutes(e.target.value)}/></label>
      <label>Maximum acceptable speed<input className="calc-field" type="number" min=".01" step="any" value={max} onChange={e => setMax(e.target.value)}/></label></div>
    <p role="status">{rate === null ? (full ? "Enter a positive watching time." : "Select videos with known durations to calculate a required speed.") :
      "Required uniform speed " + rate.toLocaleString(undefined,{maximumFractionDigits:4}) + "×."}
      {Number(max) <= 0 && " Enter a positive maximum acceptable speed."}
      {rate !== null && Number(max) > 0 && rate > Number(max) && " This exceeds your maximum acceptable speed."}</p></section>
    <FocusClock/><Guide titles={playlist.source === "demo" ? titles : []}/><section className="panel study-tools"><h3>Share and export</h3><div className="progress-actions">
      <Button size="compact" variant="outline" disabled={!stats.known} onClick={() => copy(total)}>Copy known total duration</Button>
      <Button size="compact" variant="outline" onClick={() => copy(summary)}>Copy summary</Button>
      <Button size="compact" variant="outline" onClick={() => { try {
        void copy(shareUrl(location.origin,{playlist:playlist.id,speed,selected:selected.size === playlist.videos.length ? undefined : [...selected],overrides:Object.fromEntries(overrides)}));
      } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to share selection."); } }}>Copy calculator link</Button>
      <Button size="compact" variant="outline" onClick={() => downloadText("selected-videos.csv",videoCsv(videos,speed,overrides),"text/csv;charset=utf-8")}>Video CSV</Button>
      <Button size="compact" variant="outline" onClick={() => window.print()}>Print report / PDF</Button>
      <Link className="text-link" href="/collections">Add selection to a collection</Link></div>
      {message && <p role="status">{message}</p>}{fallback && <textarea readOnly aria-label="Text to copy" value={fallback}/>}</section>
    <section className="selection-print"><h1>{playlist.title}</h1><p>{summary}</p><ol>{printing && videos.map(v => <li key={v.id}>{v.title} · {v.durationSeconds === null ? "Unknown duration" : duration(v.durationSeconds,"clock")}</li>)}</ol></section></>;
}
