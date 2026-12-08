"use client";

import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import type { SavedPlaylist } from "@/lib/progress-store";
import { calendarFile, downloadText, scheduleCsv } from "@/lib/productivity";
import { WorkloadChart } from "@/components/analytics/workload-chart";
import { Button } from "@/components/ui/button";
import { duration, timestamp } from "@/lib/duration";
import { ordinal, weekday, type PlanSettings, type StudyDay, type StudyPlan } from "@/lib/study-plan";

const time = (seconds: number) => duration(seconds, "clock");
const longDate = new Intl.DateTimeFormat("en", { weekday:"short", month:"short", day:"numeric", year:"numeric", timeZone:"UTC" });
const monthName = new Intl.DateTimeFormat("en", { month:"long", year:"numeric", timeZone:"UTC" });
const displayDate = (date: string) => longDate.format(new Date(date + "T00:00:00Z"));

function DayDetails({ day, print, completed, onTarget }: { day: StudyDay; print: boolean; completed: boolean; onTarget?: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  return <details id={"study-" + day.date} open={print || open} onToggle={e => { if (!print) setOpen(e.currentTarget.open); }}>
    <summary>{displayDate(day.date)} · {day.segments.length} video segments · {time(day.total)}</summary>
    <p>Watching {time(day.watch)} · Notes {time(day.notes)} · Practice {time(day.practice)} · Revision {time(day.revision)} · Breaks {time(day.breaks)}</p>
    {onTarget && <label className="inline-check no-print"><input type="checkbox" checked={completed} onChange={() => onTarget(day.date)}/>Daily target completed</label>}
    <ol>{day.segments.map(segment => <li key={segment.id}>
      <strong>#{segment.position} {segment.title}</strong><span>{timestamp(segment.from)}–{timestamp(segment.to)} · {time(segment.watch)} watching{segment.complete ? " · Finish video" : " · Continue next session"}</span>
    </li>)}</ol>
  </details>;
}

export function ScheduleView({ plan, settings, activity, onTarget }: { plan: StudyPlan; settings: PlanSettings; activity?: SavedPlaylist["activity"]; onTarget?: (date: string) => void }) {
  const [chosenMonth, setMonth] = useState("");
  const [print, setPrint] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrint(true));
    const after = () => setPrint(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);
  const months = useMemo(() => [...new Set(plan.days.map(day => day.date.slice(0,7)))], [plan]);
  const month = months.includes(chosenMonth) ? chosenMonth : months[0];
  const monthDays = useMemo(() => plan.days.filter(day => day.date.startsWith(month)), [plan, month]);
  const byDate = new Map(monthDays.map(day => [day.date, day]));
  const first = ordinal(month + "-01")!;
  const daysInMonth = 32 - new Date((first + 31) * 86400000).getUTCDate();
  const finish = plan.days[plan.days.length - 1].date;
  const deadline = settings.mode === "deadline";
  return <div className="plan-output">
    <section className="panel plan-card"><div className="panel-heading"><h2>{deadline && !plan.achievable ? "Earliest feasible schedule" : "Estimated completion"}</h2>
      <div className="progress-actions no-print"><Button variant="outline" size="compact" onClick={() => downloadText("study-schedule.csv",scheduleCsv(plan),"text/csv;charset=utf-8")}>Schedule CSV</Button>
      <Button variant="outline" size="compact" onClick={() => downloadText("study-calendar.ics",calendarFile(plan,crypto.randomUUID(),new Date()),"text/calendar;charset=utf-8")}>Calendar ICS</Button>
      <Button variant="outline" size="compact" onClick={() => window.print()}>Print schedule</Button></div></div>
      <strong className="finish-date">{displayDate(finish)}</strong>
      <p>{plan.days.length} study {plan.days.length === 1 ? "day" : "days"} · {time(plan.watch)} watching · {time(plan.total)} total study</p>
      {deadline && <div className="deadline-summary">
        <strong>{plan.achievable ? "Deadline achievable" : "Deadline exceeds available study time"}</strong>
        <p>{plan.available} eligible days through {settings.target}.</p>
        {plan.dailyWatch !== null && plan.dailyTotal !== null && plan.weeklyTotal !== null && plan.videosPerDay !== null ?
          <dl>{[["Watching / study day", time(plan.dailyWatch)], ["Total / study day", time(plan.dailyTotal)],
            ["Total / week (average)", time(plan.weeklyTotal)], ["Videos / study day (average)", plan.videosPerDay.toFixed(2)]].map(([label,value]) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> :
          <p>There are no eligible study days before the deadline. Extend the date or change your study days.</p>}
      </div>}
    </section>
    <section className="panel plan-card no-print"><div className="panel-heading"><h2>Study calendar</h2>
      <select className="calc-field" aria-label="Schedule month" value={month} onChange={e => setMonth(e.target.value)}>
        {months.map(m => <option key={m} value={m}>{monthName.format(new Date(m + "-01T00:00:00Z"))}</option>)}
      </select></div>
      <div className="plan-calendar">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d => <b key={d}>{d}</b>)}
        {Array.from({length:(weekday(first) + 6) % 7}, (_,i) => <span key={"blank"+i}/>)}
        {Array.from({length:daysInMonth}, (_,i) => {
          const date = month + "-" + String(i+1).padStart(2,"0");
          const scheduled = byDate.get(date);
          return scheduled ? <button key={date} type="button" aria-label={displayDate(date) + ", " + time(scheduled.total) + " total study"} onClick={() => {
            const el = document.getElementById("study-" + date) as HTMLDetailsElement | null;
            if (el) { el.open = true; el.querySelector("summary")?.focus(); el.scrollIntoView({block:"center"}); }
          }}>{i+1}</button> : <span key={date}>{i+1}</span>;
        })}
      </div>
    </section>
    <div className="no-print"><WorkloadChart days={monthDays}/></div>
    <section className="panel plan-card plan-days"><h2>Day-by-day schedule</h2>
      {(print ? plan.days : monthDays).map(day => <DayDetails key={day.date} day={day} print={print} completed={Boolean(activity?.[day.date]?.target)} onTarget={onTarget}/>)}
    </section>
  </div>;
}
