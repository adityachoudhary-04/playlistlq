"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { settingsSchema, type PlanSettings } from "@/lib/study-plan";

function Minutes({ label, name, value, max = 1440, min = 0 }: { label: string; name: string; value: number; max?: number; min?: number }) {
  return <label>{label}<input className="calc-field" name={name} type="number" min={min} max={max} step="1" defaultValue={value} required/></label>;
}

export function PlanSettingsForm({ initial, onApply, onDirty }: {
  initial: PlanSettings; onApply: (settings: PlanSettings) => void; onDirty: () => void;
}) {
  const [mode, setMode] = useState(initial.mode);
  const [weekends, setWeekends] = useState(initial.weekends);
  const [weekdays, setWeekdays] = useState(initial.weekdays);
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const hours = Number(data.get("hours"));
    const minutes = Number(data.get("minutes"));
    const result = settingsSchema.safeParse({
      mode, start: data.get("start"), target: data.get("target") ?? initial.target,
      budget: hours * 60 + minutes, weekends, weekdays,
      frequency: Number(data.get("frequency")), pause: Number(data.get("pause")),
      notes: Number(data.get("notes")), practice: Number(data.get("practice")), revision: Number(data.get("revision")),
    });
    if (!result.success) {
      const invalidDate = result.error.issues.some(issue => issue.path[0] === "start" || issue.path[0] === "target");
      setError(invalidDate ? "Enter a valid calendar date with a four-digit year." : "Enter a daily budget between 1 minute and 24 hours and check the activity times.");
      return;
    }
    setError("");
    onApply(result.data);
  }
  return <form className="panel plan-controls" onSubmit={submit} onChange={onDirty}>
    <h2>Plan settings</h2>
    <fieldset><legend>Planning mode</legend><div className="mode-options">{(["daily","deadline"] as const).map(value =>
      <label key={value}><input type="radio" name="mode" checked={mode === value} onChange={() => setMode(value)}/>
        {value === "daily" ? "Daily budget" : "Finish by date"}</label>)}</div></fieldset>
    <div className="plan-fields"><label>Study start date<input type="date" className="calc-field" name="start" defaultValue={initial.start} required/></label>
      {mode === "deadline" && <label>Target completion date<input type="date" className="calc-field" name="target" defaultValue={initial.target} required/></label>}</div>
    <fieldset><legend>Daily time available</legend><div className="plan-fields">
      <Minutes name="hours" label="Hours" value={Math.floor(initial.budget / 60)} max={24}/>
      <Minutes name="minutes" label="Minutes" value={initial.budget % 60} max={59}/>
    </div></fieldset>
    <fieldset><legend>Study days</legend>
      <label className="inline-check"><input type="checkbox" checked={weekends} onChange={e => setWeekends(e.target.checked)}/>Allow weekends</label>
      <div className="weekday-options">{[1,2,3,4,5,6,0].map(day => {
        const disabled = !weekends && (day === 6 || day === 0);
        return <label key={day}><input type="checkbox" disabled={disabled} checked={!disabled && weekdays.includes(day)}
          onChange={e => setWeekdays(e.target.checked ? [...weekdays, day] : weekdays.filter(d => d !== day))}/>
          {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][day]}</label>;
      })}</div>
    </fieldset>
    <fieldset><legend>Breaks</legend><div className="plan-fields">
      <Minutes name="frequency" label="Every active minutes" min={1} value={initial.frequency}/>
      <Minutes name="pause" label="Break minutes" value={initial.pause}/>
    </div></fieldset>
    <fieldset><legend>Learning time per hour watched</legend><div className="plan-fields three">
      <Minutes name="notes" label="Notes (min)" value={initial.notes}/>
      <Minutes name="practice" label="Practice (min)" value={initial.practice}/>
      <Minutes name="revision" label="Revision (min)" value={initial.revision}/>
    </div></fieldset>
    {error && <p role="alert" className="form-error">{error}</p>}
    <Button type="submit">Regenerate schedule</Button>
  </form>;
}
