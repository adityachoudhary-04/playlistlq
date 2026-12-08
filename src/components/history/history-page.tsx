"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListVideo, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useStudySource } from "@/components/planner/study-source";
import { DEMO_PLAYLIST } from "@/constants/demo";
import { duration } from "@/lib/duration";
import { BACKUP_LIMIT, exportProgress, importProgress, type SavedPlaylist } from "@/lib/progress-store";
import { loadPlaylist, PlaylistLookupError } from "@/services/client-playlist";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function HistoryPage() {
  const { library, ready, notice, setPlaylist, refreshPreview, renameOrFavorite, deleteSaved, clearHistory, replaceLibrary } = useStudySource();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const title = (entry: SavedPlaylist) => entry.name ?? library.previews[entry.id]?.title ?? entry.id;
  const entries = Object.values(library.records).filter(entry =>
    [title(entry), entry.id, library.previews[entry.id]?.title].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  entries.sort((a, b) => {
    if (sort === "name") return title(a).localeCompare(title(b));
    if (sort === "favorites" && a.favorite !== b.favorite) return Number(b.favorite) - Number(a.favorite);
    return sort === "oldest" ? a.accessed - b.accessed : b.accessed - a.accessed;
  });

  async function open(entry: SavedPlaylist, refresh: boolean) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(entry.id);
    setStatus("");
    try {
      const playlist = entry.id === DEMO_PLAYLIST.id ? DEMO_PLAYLIST : await loadPlaylist(entry.id, controller.signal, {reuse: !refresh});
      if (controller.signal.aborted) return;
      if (refresh) {
        refreshPreview(playlist);
        setStatus("Playlist details refreshed.");
      } else {
        setPlaylist(playlist);
        router.push("/");
      }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error instanceof PlaylistLookupError ? error.message : "Could not load the playlist. Check your connection and try again.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy("");
    }
  }

  function backup() {
    const url = URL.createObjectURL(new Blob([exportProgress(library)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "playlistiq-progress.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  async function restore(file?: File) {
    if (!file) return;
    setStatus("");
    setBusy("import");
    try {
      const data = file.size <= BACKUP_LIMIT * 3 ? importProgress(await file.text()) : null;
      if (!data) { setStatus("This file is too large or isn’t a supported PlaylistIQ progress backup."); return; }
      if (window.confirm("Replace current local history, notes, collections, progress and planner settings with this backup?")) {
        replaceLibrary(data);
        setStatus("Progress restored. Open or refresh a playlist to load its details.");
      }
    } catch { setStatus("Could not read the backup file."); }
    finally { setBusy(""); }
  }

  return <div className="history-shell">
    <header className="plan-intro"><h1>Playlist history</h1><p>Your saved playlists and manually recorded progress on this device.</p></header>
    {notice && <p className="lookup-note" role="status">{notice}</p>}
    <div className="panel history-tools">
      <label>Search playlists<input className="calc-field" type="search" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label>Sort by<select className="calc-field" value={sort} onChange={event => setSort(event.target.value)}>
        <option value="recent">Recently opened</option><option value="oldest">Oldest opened</option>
        <option value="favorites">Favorites first</option><option value="name">Name</option>
      </select></label>
      <div className="progress-actions">
        <Button size="compact" variant="outline" disabled={!ready || !!busy} onClick={backup}>Export progress</Button>
        <label className="history-import">Import progress<input type="file" accept=".json,application/json" disabled={!ready || !!busy}
          onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void restore(file); }}/></label>
        <Button size="compact" variant="outline" disabled={!ready || !!busy || (!Object.keys(library.records).length && !library.collections.length && !notice)} onClick={() => {
          if (window.confirm("Clear saved playlists, collections, notes, favorites and progress from this browser? Your YouTube data is unaffected.")) {
            clearHistory();
            setStatus("Local history cleared.");
          }
        }}>Clear history</Button>
      </div>
    </div>
    <p className="history-status" role="status">{status}</p>
    {!ready ? <p role="status">Loading local history…</p> : !entries.length ?
      <div className="panel empty-state"><ListVideo size={27}/><h2>{query ? "No matching playlists" : "No saved playlists yet"}</h2>
        {!query && <Link href="/" className="text-link">Open calculator</Link>}</div> :
      <ul className="history-grid">{entries.map(entry => {
        const preview = library.previews[entry.id];
        const isDemo = entry.id === DEMO_PLAYLIST.id;
        const displayTitle = title(entry);
        const completed = preview?.completed ?? Object.values(entry.progress).filter(item => item.done).length;
        return <li key={entry.id} className="panel history-card">
          {preview?.thumbnail ? <Image src={preview.thumbnail} alt="" width={320} height={180} unoptimized/> :
            <div className="history-cover"><ListVideo size={30}/></div>}
          <div className="history-card-copy">
            <div className="panel-heading"><h2>{displayTitle}</h2>
              <Button size="icon" variant="ghost" disabled={!!busy} aria-label={`Favorite ${displayTitle}`}
                aria-pressed={entry.favorite} onClick={() => renameOrFavorite(entry.id, { favorite: !entry.favorite })}>
                <Star size={17} fill={entry.favorite ? "currentColor" : "none"}/>
              </Button>
            </div>
            {isDemo && <span className="count-pill">Demo playlist</span>}
            {preview ? <p>{duration(preview.seconds, "clock")} known duration · {completed} of {preview.entries} watched</p>
              : <p>{completed} watched entries saved · Refresh for playlist details</p>}
            {preview && preview.entries > 0 && <progress value={completed} max={preview.entries} aria-label={`${displayTitle} progress`}/>}
            <p>Last opened <time dateTime={new Date(entry.accessed).toISOString()}>{dateFormat.format(entry.accessed)}</time></p>
            <div className="progress-actions">
              <Button size="compact" disabled={!!busy} onClick={() => void open(entry, false)}>{busy === entry.id ? "Loading…" : "Open"}</Button>
              <Button variant="outline" size="compact" disabled={!!busy} onClick={() => void open(entry, true)}>Refresh</Button>
              <Button variant="outline" size="compact" disabled={!!busy} onClick={() => {
                const name = window.prompt("Custom playlist name (leave blank to use the original name)", entry.name ?? "");
                if (name === null) return;
                if (name.trim().length > 120) { setStatus("Use at most 120 characters for a playlist name."); return; }
                renameOrFavorite(entry.id, { name: name.trim() || undefined });
              }}>Rename</Button>
              <Button variant="outline" size="compact" disabled={!!busy} onClick={() => {
                if (window.confirm(`Remove “${displayTitle}” and its progress from this browser?`)) deleteSaved(entry.id);
              }}>Delete</Button>
            </div>
          </div>
        </li>;
      })}</ul>}
  </div>;
}
