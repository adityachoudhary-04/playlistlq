"use client";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { elapsedMs, focusPhase } from "@/lib/productivity";
import { timestamp } from "@/lib/duration";

const clock = z.object({ banked: z.number().nonnegative(), started: z.number().nonnegative().nullable() });
const schema = z.object({ work: z.number().int().min(1).max(240), rest: z.number().int().min(1).max(120), pomodoro: clock, session: clock });
const stopped = { banked: 0, started: null };
const initial: z.infer<typeof schema> = {work:25,rest:5,pomodoro:stopped,session:stopped};
const key = "playlistiq.timers.v1";
export function FocusClock() {
  const [state,set] = useState(initial);
  const [ready,setReady] = useState(false);
  const [now,setNow] = useState(0);
  const [notice,setNotice] = useState("");
  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) set(schema.parse(JSON.parse(raw))); }
    catch { setNotice("Saved timers could not be read."); }
    setNow(Date.now()); setReady(true);
    const refresh = () => setNow(Date.now());
    document.addEventListener("visibilitychange",refresh);
    return () => document.removeEventListener("visibilitychange",refresh);
  },[]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(key,JSON.stringify(state)); } catch { setNotice("Timers are available in this tab only."); }
  },[ready,state]);
  useEffect(() => {
    if (state.session.started === null && state.pomodoro.started === null) return;
    const tick = setInterval(() => setNow(Date.now()),500);
    return () => clearInterval(tick);
  },[state.session.started,state.pomodoro.started]);
  function toggle(which: "session" | "pomodoro") {
    const time = Date.now(); setNow(time);
    set(s => { const c = s[which]; return {...s,[which]:c.started === null ? {...c,started:time} : {banked:elapsedMs(c.banked,c.started,time),started:null}}; });
  }
  const phase = focusPhase(elapsedMs(state.pomodoro.banked,state.pomodoro.started,now),state.work*60000,state.rest*60000);
  return <section className="panel study-tools" onKeyDown={e => {
    if (e.altKey && !e.repeat && ["p","s"].includes(e.key.toLowerCase())) { e.preventDefault(); toggle(e.key.toLowerCase() === "p" ? "pomodoro" : "session"); }
  }}><h3>Focus timers</h3><div className="progress-actions">{(["work","rest"] as const).map(k => <label key={k}>{k === "work" ? "Focus minutes" : "Break minutes"}
    <input type="number" className="calc-field" min={1} max={k === "work" ? 240 : 120} value={state[k]} disabled={state.pomodoro.started !== null}
      onChange={e => { const value = Number(e.target.value); if (schema.shape[k].safeParse(value).success) set({...state,[k]:value}); }}/></label>)}</div>
    {(["pomodoro","session"] as const).map(which => <div className="progress-actions" key={which}>
      <strong>{which === "pomodoro" ? phase.label + " remaining " + timestamp(Math.ceil(phase.left/1000)) : "Learning session " + timestamp(Math.floor(elapsedMs(state.session.banked,state.session.started,now)/1000))}</strong>
      <Button size="compact" disabled={!ready} onClick={() => toggle(which)}>{state[which].started === null ? "Start / resume" : "Pause"} {which}</Button>
      <Button size="compact" variant="outline" onClick={() => set({...state,[which]:stopped})}>Reset {which}</Button></div>)}
    <p className="calc-note">With a timer control focused, Alt+P toggles Pomodoro and Alt+S toggles the learning session.</p>{notice && <p role="status">{notice}</p>}</section>;
}
