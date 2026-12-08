"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useStudySource } from "@/components/planner/study-source";
import { timestamp } from "@/lib/duration";
import { VideoTools } from "@/components/productivity/video-tools";
import { savedSeconds } from "@/lib/progress";
import type { Lesson } from "@/types/playlist";

export function WatchControls({ video, position, previous }: { video: Lesson; position: number; previous: () => readonly Lesson[] }) {
  const { record, changeProgress } = useStudySource();
  const progress = record?.progress[video.id];
  const elapsed = savedSeconds(video, progress);
  const [draft, setDraft] = useState<string | null>(null);
  const [expanded,setExpanded] = useState(false);
  return <details className="watch-controls" onToggle={e => setExpanded(e.currentTarget.open)}>
    <summary>{progress?.done ? "Watched" : elapsed ? "Saved at " + timestamp(elapsed) : "Unwatched"} · Progress</summary>
    <div className="progress-actions">
      <Button size="compact" variant="outline" onClick={() => {
        setDraft(null);
        changeProgress([video], progress?.done ? "unwatch" : "watch");
      }}>{progress?.done ? "Mark unwatched" : "Mark watched"}</Button>
      {position > 1 && <Button size="compact" variant="outline" onClick={() => changeProgress(previous(), "watch")}>Mark previous videos watched</Button>}
    </div>
    {video.durationSeconds !== null && video.durationSeconds > 0 && <form className="progress-actions" onSubmit={event => {
      event.preventDefault();
      const seconds = Number(draft ?? elapsed);
      changeProgress([video], "partial", seconds);
      setDraft(null);
    }}>
      <label>Position in seconds
        <input className="calc-field" type="number" min="0" max={video.durationSeconds} step="any" required
          aria-label={`Saved position in seconds for video ${position}`} value={draft ?? elapsed} onChange={event => setDraft(event.target.value)}/>
      </label>
      <Button type="submit" size="compact" variant="outline">Save position</Button>
      {elapsed > 0 && !progress?.done && <Button type="button" size="compact" variant="outline" onClick={() => {
        setDraft(null);
        changeProgress([video], "unwatch");
      }}>Clear position</Button>}
    </form>}
    {expanded && <VideoTools video={video} elapsed={elapsed}/>}
  </details>;
}
