"use client";
import { useEffect, useRef, useState } from "react";
import { useStudySource } from "@/components/planner/study-source";
import { Button } from "@/components/ui/button";
import { timestamp } from "@/lib/duration";
import { loadIframeApi, playerProgress, type EmbeddedPlayer } from "@/services/iframe-player";
import type { Lesson } from "@/types/playlist";

function Player({ video, start }: {video: Lesson; start: number}) {
  const { changeProgress } = useStudySource();
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<EmbeddedPlayer | null>(null);
  const change = useRef(changeProgress);
  const initial = useRef(start);
  const [rates,setRates] = useState<number[]>([]);
  const [rate,setRate] = useState(1);
  const [error,setError] = useState("");
  useEffect(() => { change.current = changeProgress; },[changeProgress]);
  useEffect(() => {
    let closed = false;
    let ticker: ReturnType<typeof setInterval> | undefined;
    const save = (state: number, player: EmbeddedPlayer) => {
      const update = playerProgress(state,player.getCurrentTime(),video.durationSeconds);
      if (!closed && update) change.current([video],update.action,update.seconds);
    };
    loadIframeApi().then(api => {
      if (closed || !host.current || !video.videoId) return;
      const mount = document.createElement("div");
      host.current.replaceChildren(mount);
      instance.current = new api.Player(mount,{videoId:video.videoId,playerVars:{origin:location.origin,start:Math.floor(initial.current),playsinline:1},events:{
        onReady: ({target}) => { if (!closed) { setRates(target.getAvailablePlaybackRates()); setRate(target.getPlaybackRate()); } },
        onStateChange: ({data,target}) => {
          if (closed) return;
          clearInterval(ticker);
          if (data === 1) { setRates(target.getAvailablePlaybackRates()); ticker = setInterval(() => save(2,target),10000); }
          else save(data,target);
        },
        onPlaybackRateChange: ({data}) => { if (!closed) setRate(data); },
        onError: () => { clearInterval(ticker); if (!closed) setError("YouTube could not play this video here."); }
      }});
    }).catch(() => { if (!closed) setError("The YouTube player could not load."); });
    return () => { closed = true; clearInterval(ticker); instance.current?.destroy(); instance.current = null; };
  },[video]);
  return <div><div className="embedded-video" ref={host}/>{error && <p role="alert">{error}</p>}
    {rates.length > 0 && <label>Player speed<select value={rate} onChange={e => instance.current?.setPlaybackRate(Number(e.target.value))}>{rates.map(n => <option key={n} value={n}>{n}×</option>)}</select></label>}
    <a className="text-link" href={"https://www.youtube.com/watch?" + new URLSearchParams({v:video.videoId!,t:String(Math.floor(start))})}>Open on YouTube</a></div>;
}
export function VideoTools({ video, elapsed }: {video: Lesson; elapsed: number}) {
  const { record,annotate } = useStudySource();
  const entry = record?.annotations?.[video.id];
  const [open,setOpen] = useState(false);
  const [stamp,setStamp] = useState("");
  const [playing,setPlaying] = useState<number | null>(null);
  const stamps = entry?.stamps ?? [];
  return <details onToggle={e => { setOpen(e.currentTarget.open); if (!e.currentTarget.open) setPlaying(null); }}><summary>Notes, timestamps and player</summary>
    {open && <div className="study-tools"><label>Personal note<textarea maxLength={8000} value={entry?.note ?? ""} onChange={e => annotate(video.id,e.target.value,stamps)}/></label>
      <form className="progress-actions" onSubmit={e => { e.preventDefault(); annotate(video.id,entry?.note ?? "",[...new Set([...stamps,Number(stamp)])].sort((a,b)=>a-b)); setStamp(""); }}>
        <label>Timestamp in seconds<input type="number" min="0" max={video.durationSeconds ?? Number.MAX_SAFE_INTEGER} required value={stamp} onChange={e => setStamp(e.target.value)}/></label>
        <Button size="compact" type="submit" disabled={stamps.length >= 500}>Save timestamp</Button></form>
      {stamps.map(n => <div className="progress-actions" key={n}>{video.videoId ? <Button size="compact" variant="outline" onClick={() => setPlaying(n)}>{timestamp(n)}</Button> : timestamp(n)}
        <Button size="compact" variant="ghost" aria-label={"Remove timestamp " + timestamp(n)} onClick={() => annotate(video.id,entry?.note ?? "",stamps.filter(s => s !== n))}>Remove</Button></div>)}
      {video.videoId && <Button size="compact" onClick={() => setPlaying(playing === null ? elapsed : null)}>{playing !== null ? "Close player" : "Play from " + timestamp(elapsed)}</Button>}
      {playing !== null && <Player key={playing} video={video} start={playing}/>}</div>}</details>;
}
