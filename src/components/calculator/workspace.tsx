"use client";

import { useEffect, useRef, useState } from "react";
import { Calculator, Clipboard, FlaskConical, Link2, ListVideo, LoaderCircle, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DEMO_PLAYLIST, EXAMPLE_URL } from "@/constants/demo";
import { playlistInput } from "@/services/playlist";
import Link from "next/link";
import { useStudySource } from "@/components/planner/study-source";
import { Results } from "./results";
import { loadPlaylist, PlaylistLookupError } from "@/services/client-playlist";

export function Workspace() {
  const [draftUrl, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const { playlist, setPlaylist, library, restoring, restoreError, notice, cancelRestore } = useStudySource();
  const url = draftUrl ?? (library.active && library.active !== DEMO_PLAYLIST.id ? library.active : "");
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const [retry, setRetry] = useState(false);
  useEffect(() => () => { controller.current?.abort(); request.current++; }, []);

  function cancel() {
    cancelRestore();
    controller.current?.abort();
    setRetry(false);
    request.current++;
    setLoading(false);
    setError("");
  }
  async function calculate(value: string) {
    cancel();
    setUrl(value);
    setPlaylist(null);
    const parsed = playlistInput.safeParse(value);
    if (!parsed.success) {
      setError("Enter a YouTube playlist ID or a YouTube link containing list=.");
      input.current?.focus();
      return;
    }
    if (parsed.data === DEMO_PLAYLIST.id) {
      setPlaylist(DEMO_PLAYLIST);
      return;
    }
    const id = request.current;
    const abort = new AbortController();
    controller.current = abort;
    setLoading(true);
    try {
      const next = await loadPlaylist(parsed.data, abort.signal);
      if (id === request.current) setPlaylist(next);
    } catch (cause) {
      if (id !== request.current) return;
      setError(cause instanceof PlaylistLookupError ? cause.message : "Could not load this playlist. Check your connection and retry.");
      setRetry(cause instanceof PlaylistLookupError ? cause.retry : true);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }
  function example() {
    setUrl(EXAMPLE_URL);
    calculate(EXAMPLE_URL);
  }
  async function paste() {
    cancel();
    const id = request.current;
    try {
      const value = await navigator.clipboard.readText();
      if (id !== request.current) return;
      if (value.trim()) setUrl(value.trim());
      else setError("Your clipboard is empty. Copy a playlist link first.");
    } catch {
      if (id === request.current) setError("Clipboard access is unavailable. Paste your link directly into the field.");
    }
    if (id === request.current) input.current?.focus();
  }
  function clear() {
    cancel(); setUrl(""); setPlaylist(null); input.current?.focus();
  }

  return <>
    {notice && <p className="lookup-note" role="status">{notice}</p>}
    <form className="panel url-panel" noValidate onSubmit={e => { e.preventDefault(); calculate(url); }}>
      <label htmlFor="playlist-url">Playlist URL</label>
      <div className="form-row"><div className="input-wrap"><Link2 size={19} aria-hidden="true"/>
        <input id="playlist-url" ref={input} type="text" maxLength={2048} autoComplete="off" spellCheck={false} value={url}
          placeholder="Paste a YouTube playlist link or ID" aria-invalid={error ? true : undefined}
          aria-describedby={error ? "url-error" : undefined} onChange={e => { cancel(); setUrl(e.target.value); }}/>
        {url && <Button className="clear-button" variant="ghost" size="icon" aria-label="Clear playlist URL and results" onClick={clear}><X size={15}/></Button>}
        <Button className="paste-button" variant="outline" size="compact" onClick={paste}><Clipboard size={14}/>Paste</Button>
      </div>
      <Button type="submit" className="calculate-button" disabled={loading}>{loading ? <LoaderCircle size={17} className="spin"/> : <Calculator size={17}/>}Calculate</Button></div>
      {restoreError && <p role="alert" className="form-error">{restoreError}</p>}
      {error && <p role="alert" id="url-error" className="form-error">{error} {retry && <button type="button" className="text-link underline" onClick={() => calculate(url)}>Retry lookup</button>}</p>}
      <div className="example-row"><span>Try an example</span><button type="button" onClick={example}><Play size={11} fill="currentColor"/>Python for Data Science</button></div>
      <p className="lookup-terms">By choosing Calculate for a live lookup, you agree to the <Link href="/privacy">privacy notice</Link> and <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.</p>
    </form>
    <section className="results" aria-labelledby="results-title"><div className="results-heading"><h2 id="results-title">Playlist overview</h2>
      {playlist?.source === "demo" && <span className="demo-badge"><FlaskConical size={13}/>Demo mode</span>}</div>
      <div aria-busy={loading || restoring}>{loading || restoring ? <div className="result-grid" role="status"><span className="sr-only">Loading playlist from YouTube</span>
        <Skeleton className="result-skeleton"/><Skeleton className="result-skeleton"/></div> :
        playlist ? <Results key={playlist.id} playlist={playlist}/> : <div className="panel empty-state">
          <ListVideo size={30}/><h3>No playlist loaded</h3><p>Enter a playlist link or try the example below.</p>
          <Button variant="outline" onClick={example}>Load example playlist</Button></div>}</div>
    </section>
  </>;
}
