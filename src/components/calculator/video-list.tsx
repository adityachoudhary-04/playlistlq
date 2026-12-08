"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { ImageOff, ListVideo } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Availability, Playlist } from "@/types/playlist";
import { adjustedDuration, duration, effectiveSpeed, type DurationFormat } from "@/lib/duration";
import { MAX_SPEED, MIN_SPEED, parseSpeed, SPEED_STEP } from "@/lib/playback";
import { selectAll, selectRange, visibleVideos, type DurationFilter, type IndexedVideo, type VideoSort } from "@/lib/video-selection";
import { WatchControls } from "./watch-controls";
import { useStudySource } from "@/components/planner/study-source";
import { LessonCover } from "./cover";

const PAGE_SIZE = 25;
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const labels: Record<Availability, string> = {
  available: "Available", private: "Private video", deleted: "Deleted video", unavailable: "Unavailable",
  live: "Live now", upcoming: "Upcoming stream", "unknown-duration": "Duration unavailable",
};

type Props = {
  playlist: Playlist;
  entries: readonly IndexedVideo[];
  selected: ReadonlySet<string>;
  onSelection: (value: Set<string>) => void;
  onToggle: (id: string) => void;
  speed: number;
  overrides: ReadonlyMap<string, number>;
  onOverride: (id: string, value: number | null) => void;
  cumulative: ReadonlyMap<string, number>;
  format: DurationFormat;
};

function VideoRow({ row, playlist, selected, onToggle, speed, override, onOverride, cumulative, format }: {
  row: IndexedVideo;
  playlist: Playlist;
  selected: boolean;
  onToggle: Props["onToggle"];
  speed: number;
  override: number | undefined;
  onOverride: Props["onOverride"];
  cumulative: number | undefined;
  format: DurationFormat;
}) {
  const { video, position, seconds } = row;
  const [draft, setDraft] = useState<string | null>(null);
  const demo = playlist.source === "demo";
  const link = !demo && video.videoId
    ? "https://www.youtube.com/watch?" + new URLSearchParams({ v: video.videoId, list: playlist.id, index: String(position) })
    : null;
  const info = [row.date !== null ? dateFormat.format(row.date) : "", row.views !== null ? row.views.toLocaleString("en") + " views" : "",
    video.availability && video.availability !== "available" ? labels[video.availability] : ""].filter(Boolean).join(" · ");
  const invalid = draft !== null && draft !== "" && parseSpeed(draft) === null;
  const adjusted = seconds === null ? null : adjustedDuration(seconds, effectiveSpeed(speed, override));

  return <li value={position}>
    <div className="video-row-top">
      <input type="checkbox" checked={selected} aria-label={`Select video ${position}: ${video.title}`} onChange={() => onToggle(video.id)}/>
      <span className="lesson-index">#{position}</span>
      {demo ? <LessonCover index={row.index}/> : video.thumbnail
        ? <Image className="yt-lesson-image thumb-link" alt="" src={video.thumbnail} width={68} height={42} unoptimized/>
        : <span className="video-thumb-placeholder" aria-hidden="true"><ImageOff size={16}/></span>}
      <div className="lesson-info">
        <h4>{link ? <a href={link} aria-label={`${video.title} on YouTube`}>{video.title}</a> : video.title}</h4>
        {(demo ? video.topic : info) && <p>{demo ? video.topic : info}</p>}
      </div>
    </div>
    <div className="video-row-bottom">
      <dl className="video-timings">
        <div><dt>Original</dt><dd>{seconds === null ? "—" : duration(seconds, format)}</dd></div>
        <div><dt>Adjusted</dt><dd>{adjusted === null ? "—" : duration(adjusted, format)}</dd></div>
        <div><dt>Cumulative</dt><dd>{cumulative === undefined ? "—" : duration(cumulative, format)}</dd></div>
      </dl>
      <label className="video-speed">
        <span>Video speed</span>
        <input className="calc-field" type="number" min={MIN_SPEED} max={MAX_SPEED} step={SPEED_STEP}
          aria-label={`Playback speed for video ${position}`} placeholder={speed + "×"} value={draft ?? override ?? ""}
          aria-invalid={invalid} title={invalid ? "Enter 0.25–4 with up to two decimal places" : "Leave blank to use the playlist speed"}
          onChange={event => {
            const raw = event.target.value;
            setDraft(raw);
            const next = parseSpeed(raw);
            if (next !== null || (raw === "" && !event.target.validity.badInput)) onOverride(video.id, next);
          }}
          onBlur={() => setDraft(null)}/>
        {invalid && <span className="video-speed-error">Use 0.25–4 (up to two decimals).</span>}
      </label>
    </div>
    <WatchControls video={video} position={position} previous={() => playlist.videos.slice(0, row.index)}/>
  </li>;
}

export function VideoList({ playlist, entries, selected, onSelection, onToggle, speed, overrides, onOverride, cumulative, format }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DurationFilter>("all");
  const [sort, setSort] = useState<VideoSort>("original");
  const { record } = useStudySource();
  const [watchFilter, setWatchFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [rangeError, setRangeError] = useState("");
  const matches = useMemo(() => visibleVideos(entries, query, filter, sort).filter(({ video }) =>
    watchFilter === "all" || Boolean(record?.progress[video.id]?.done) === (watchFilter === "watched")),
  [entries, query, filter, sort, record?.progress, watchFilter]);
  const maxPosition = Math.max(playlist.totalVideoCount ?? 0, entries.at(-1)?.position ?? 0);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1));
  const offset = currentPage * PAGE_SIZE;
  const list = useRef<HTMLOListElement>(null);

  function changePage(next: number) {
    setPage(next);
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ block: "start" });
  }

  function applyRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selection = selectRange(entries, Number(start), Number(end), maxPosition);
    if (!selection || !/^\d+$/.test(start) || !/^\d+$/.test(end)) {
      setRangeError(`Enter a start and end from 1 to ${maxPosition}, with the start first.`);
      return;
    }
    onSelection(selection);
    setRangeError(selection.size ? "" : "YouTube returned no entries in that range.");
  }

  return <section className="panel video-panel">
    <div className="panel-heading">
      <div className="group-heading"><ListVideo/><h3>Video list</h3></div>
      <span className="count-pill" aria-live="polite">{selected.size} of {entries.length} selected</span>
    </div>
    {entries.length === 0 ? <p className="lookup-note">{playlist.totalVideoCount ? "YouTube returned no visible playlist entries." : "This playlist is empty."}</p> : <>
      <div className="video-tools">
        <div className="video-actions">
          <Button size="compact" variant="outline" onClick={() => onSelection(selectAll(entries))}>Select all</Button>
          <Button size="compact" variant="outline" onClick={() => onSelection(new Set())}>Deselect all</Button>
        </div>
        <form className="range-form" onSubmit={applyRange} noValidate aria-label="Select a video range">
          <label>Start video<input className="calc-field" type="number" min="1" max={maxPosition} value={start}
            aria-describedby={rangeError ? "range-error" : undefined} onChange={event => { setStart(event.target.value); setRangeError(""); }}/></label>
          <label>End video<input className="calc-field" type="number" min="1" max={maxPosition} value={end}
            aria-describedby={rangeError ? "range-error" : undefined} onChange={event => { setEnd(event.target.value); setRangeError(""); }}/></label>
          <Button size="compact" type="submit" variant="outline">Select range</Button>
        </form>
        {rangeError && <p className="form-error" id="range-error" role="alert">{rangeError}</p>}
        <div className="video-filters">
          <label>Search by title<input className="calc-field" type="search" value={query}
            onChange={event => { setQuery(event.target.value); setPage(0); }} placeholder="Search videos"/></label>
          <label>Duration<select className="calc-field" value={filter} onChange={event => { setFilter(event.target.value as DurationFilter); setPage(0); }}>
            <option value="all">Any duration</option><option value="short">Under 10 min</option>
            <option value="medium">10–30 min</option><option value="long">Over 30 min</option><option value="unknown">Unknown</option>
          </select></label>
          <label>Watch status<select className="calc-field" value={watchFilter} onChange={event => { setWatchFilter(event.target.value); setPage(0); }}>
            <option value="all">All videos</option><option value="watched">Watched</option><option value="unwatched">Unwatched</option>
          </select></label>
          <label>Sort by<select className="calc-field" value={sort} onChange={event => { setSort(event.target.value as VideoSort); setPage(0); }}>
            <option value="original">Original playlist order</option><option value="duration-asc">Shortest first</option>
            <option value="duration-desc">Longest first</option><option value="date-desc">Newest first</option>
            <option value="date-asc">Oldest first</option><option value="views-desc">Most views</option><option value="views-asc">Fewest views</option>
          </select></label>
        </div>
        <p className="calc-note">Cumulative time follows the selected videos in playlist order. Blank video speeds use the playlist speed.</p>
      </div>
      {matches.length === 0 && <p className="lookup-note" role="status">No videos match your search and filters.</p>}
      <ol ref={list} tabIndex={-1} className="lesson-list selectable-videos" aria-label="Playlist videos">{matches.slice(offset, offset + PAGE_SIZE).map(row =>
        <VideoRow key={row.video.id} row={row} playlist={playlist} selected={selected.has(row.video.id)} onToggle={onToggle}
          speed={speed} override={overrides.get(row.video.id)} onOverride={onOverride} cumulative={cumulative.get(row.video.id)} format={format}/>
      )}</ol>
      {matches.length > PAGE_SIZE && <nav className="video-pagination" aria-label="Video pages">
        <Button size="compact" variant="outline" disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}>Previous</Button>
        <span role="status">{offset + 1}–{Math.min(offset + PAGE_SIZE, matches.length)} of {matches.length}</span>
        <Button size="compact" variant="outline" disabled={offset + PAGE_SIZE >= matches.length} onClick={() => changePage(currentPage + 1)}>Next</Button>
      </nav>}
    </>}
  </section>;
}
