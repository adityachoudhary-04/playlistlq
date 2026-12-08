"use client";

import { useState } from "react";
import { Gauge, Zap } from "lucide-react";
import { MAX_SPEED, MIN_SPEED, parseSpeed, PRESET_SPEEDS, SPEED_STEP } from "@/lib/playback";
import { duration, type DurationFormat, type playlistStats } from "@/lib/duration";

type Props = {
  speed: number;
  onSpeed: (value: number) => void;
  stats: ReturnType<typeof playlistStats>;
  format: DurationFormat;
  hasTime: boolean;
  comparison: { speed: number; seconds: number | null }[];
};

export function PlaybackPanel({ speed, onSpeed, stats, format, hasTime, comparison }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && draft !== "" && parseSpeed(draft) === null;
  const extra = stats.saved < 0;
  const adjusted = hasTime ? duration(stats.adjusted, format) : "Unavailable";

  function setSpeed(value: number) {
    setDraft(null);
    onSpeed(value);
  }

  return <section className="panel speed-panel">
    <div className="group-heading"><Gauge/><h3>Playback speed</h3></div>
    <div className="speed-options speed-presets" role="group" aria-label="Playback speed presets">
      {PRESET_SPEEDS.map(option => <button type="button" key={option} aria-pressed={option === speed}
        onClick={() => setSpeed(option)}>{option}×</button>)}
    </div>
    <div className="speed-custom">
      <label>Custom speed slider
        <input type="range" min={MIN_SPEED} max={MAX_SPEED} step={SPEED_STEP} value={speed}
          onChange={event => setSpeed(event.target.valueAsNumber)}/>
      </label>
      <label>Custom speed
        <input className="calc-field" type="number" min={MIN_SPEED} max={MAX_SPEED} step={SPEED_STEP}
          value={draft ?? speed} aria-invalid={invalid} aria-describedby="speed-limits"
          onChange={event => {
            const raw = event.target.value;
            setDraft(raw);
            const next = parseSpeed(raw);
            if (next !== null) onSpeed(next);
          }} onBlur={() => setDraft(null)}/>
      </label>
    </div>
    <p id="speed-limits" className="calc-note">{invalid ? "Enter a speed from 0.25 to 4 with up to two decimal places." : "YouTube’s native player may offer fewer speeds."}</p>
    <div className="speed-summary" aria-live="polite">
      <p>Adjusted duration</p><strong>{adjusted}</strong>
      {stats.percentSaved !== null && <div className={extra ? "time-saved time-extra" : "time-saved"}>
        <Zap size={14}/><span>{duration(Math.abs(stats.saved), format)} {extra ? "additional time" : "saved"}</span>
        <b>{Math.abs(stats.percentSaved).toLocaleString("en", { maximumFractionDigits: 1 })}% {extra ? "more" : "saved"}</b>
      </div>}
    </div>
    <details className="speed-comparison" open>
      <summary>Compare playback speeds</summary>
      <table>
        <caption>Per-video speeds stay fixed across this comparison.</caption>
        <thead><tr><th scope="col">Speed</th><th scope="col">Adjusted duration</th></tr></thead>
        <tbody>{comparison.map(row => <tr key={row.speed} className={speed === row.speed ? "current-speed" : undefined}>
          <th scope="row">{row.speed}×</th><td>{row.seconds === null ? (hasTime ? duration(0, format) : "Unavailable") : duration(row.seconds, format)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </section>;
}
