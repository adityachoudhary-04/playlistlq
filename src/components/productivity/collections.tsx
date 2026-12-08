"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useStudySource } from "@/components/planner/study-source";
import { ScheduleView } from "@/components/planner/schedule-view";
import { Button } from "@/components/ui/button";
import { DEMO_PLAYLIST } from "@/constants/demo";
import { duration } from "@/lib/duration";
import { PRESET_SPEEDS } from "@/lib/playback";
import { appendSelection, type Collection } from "@/lib/productivity";
import { defaultSettings, localToday, scheduleStudy } from "@/lib/study-plan";
import { loadPlaylist } from "@/services/client-playlist";
import type { Playlist } from "@/types/playlist";

function Editor({ collection }: {collection: Collection}) {
  const { playlist,selected,comparisonPlaylists,updateCollections,plannerSettings } = useStudySource();
  const [sources,setSources] = useState<Playlist[]>([]);
  const [lookup,setLookup] = useState("");
  const [retry,setRetry] = useState(0);
  const [status,setStatus] = useState("");
  const [rename,setRename] = useState(collection.name);
  const [schedule,setSchedule] = useState(false);
  const sourceIds = JSON.stringify([...new Set(collection.items.map(i => i.playlist))].sort());
  useEffect(() => {
    const controller = new AbortController();
    const ids: string[] = JSON.parse(sourceIds);
    const loaded = [DEMO_PLAYLIST,...comparisonPlaylists,playlist].filter((p): p is Playlist => !!p);
    setLookup(ids.length ? "Loading collection details…" : "");
    async function resolve() {
      const results: Playlist[] = [];
      const failed: string[] = [];
      for (const id of ids) {
        if (controller.signal.aborted) return;
        try { results.push(loaded.find(p => p.id === id) ?? await loadPlaylist(id,controller.signal,{reuse:true})); }
        catch { failed.push(id); }
      }
      if (!controller.signal.aborted) { setSources(results); setLookup(failed.length ? "Could not load details for " + failed.join(", ") : ""); }
    }
    void resolve();
    return () => controller.abort();
  },[sourceIds,playlist,comparisonPlaylists,retry]);
  function edit(change: (c: Collection) => Collection) {
    updateCollections(list => list.map(c => c.id === collection.id ? change(c) : c));
  }
  const videos = useMemo(() => {
    const byId = new Map(sources.flatMap(source => source.videos.map(v => [source.id + ":" + v.id,v] as const)));
    return collection.items.map((item,index) => {
      const id = item.playlist + ":" + item.item;
      const v = byId.get(id);
      return {...v,id,position:index+1,title:v?.title ?? "Unavailable entry " + item.item,durationSeconds:v?.durationSeconds ?? null};
    });
  },[sources,collection.items]);
  const known = videos.filter(v => v.durationSeconds !== null);
  const total = known.reduce((sum,v) => sum + v.durationSeconds!,0);
  const done = collection.items.filter(i => i.done).length;
  const settings = useMemo(() => plannerSettings ?? defaultSettings(localToday(new Date())),[plannerSettings]);
  const result = useMemo(() => {
    if (!schedule) return null;
    const remaining = videos.filter((_,i) => !collection.items[i].done);
    if (!remaining.length) return {message:"No unfinished videos to schedule."};
    try { return {plan:scheduleStudy(remaining,collection.speed,new Map(),settings)}; }
    catch (error) { return {message:error instanceof Error ? error.message : "Unable to schedule collection."}; }
  },[schedule,videos,collection,settings]);
  function move(index: number, offset: number) {
    edit(c => { const items = [...c.items]; [items[index],items[index+offset]] = [items[index+offset],items[index]]; return {...c,items}; });
  }
  return <><section className="panel study-tools"><h2>{collection.name}</h2>
    <form className="progress-actions" onSubmit={e => { e.preventDefault(); if (rename.trim()) edit(c => ({...c,name:rename.trim()})); }}>
      <label>Collection name<input className="calc-field" maxLength={120} required value={rename} onChange={e => setRename(e.target.value)}/></label>
      <Button size="compact" type="submit" disabled={!rename.trim()}>Rename</Button></form>
    <div className="progress-actions"><Button disabled={!playlist || !selected.size} onClick={() => {
      if (!playlist) return;
      const addition = appendSelection(collection,playlist.id,playlist.videos.filter(v => selected.has(v.id)));
      edit(() => addition.collection); setStatus("Added " + (addition.collection.items.length-collection.items.length) + " videos. Skipped " + addition.duplicates + " duplicates.");
    }}>Add {selected.size} selected videos</Button><Link className="text-link" href="/">Choose videos in calculator</Link></div>
    {playlist && <p className="calc-note">Current playlist · {playlist.title}</p>}
    {status && <p role="status">{status}</p>}{lookup && <p role="status">{lookup} {lookup.startsWith("Could") && <Button size="compact" onClick={() => setRetry(retry+1)}>Retry</Button>}</p>}
    <label>Collection playback speed<select className="calc-field" value={collection.speed} onChange={e => edit(c => ({...c,speed:Number(e.target.value)}))}>
      {[...new Set([...PRESET_SPEEDS,collection.speed])].sort((a,b)=>a-b).map(s => <option value={s} key={s}>{s}×</option>)}</select></label>
    <p>{done} of {videos.length} completed · {known.length} timed · Known duration {known.length ? duration(total) : "Unavailable"} · At selected speed {known.length ? duration(total/collection.speed) : "Unavailable"}</p>
    <ol className="collection-list">{videos.map((v,i) => <li key={v.id}><strong>{i+1}. {v.title}</strong> · {v.durationSeconds === null ? "Unknown duration" : duration(v.durationSeconds)}
      <div className="progress-actions"><label><input type="checkbox" checked={collection.items[i].done} onChange={() => edit(c => ({...c,items:c.items.map((item,j) => j===i ? {...item,done:!item.done} : item)}))}/> Completed</label>
      <Button variant="outline" size="compact" disabled={!i} aria-label={"Move up " + v.title} onClick={() => move(i,-1)}>Move up</Button>
      <Button variant="outline" size="compact" disabled={i+1===videos.length} aria-label={"Move down " + v.title} onClick={() => move(i,1)}>Move down</Button>
      <Button variant="outline" size="compact" onClick={() => edit(c => ({...c,items:c.items.filter((_,j) => j!==i)}))}>Remove</Button>
      {collection.items[i].video && <a className="text-link" href={"https://www.youtube.com/watch?v=" + encodeURIComponent(collection.items[i].video!)}>Watch on YouTube</a>}</div></li>)}</ol>
    <Button disabled={!videos.length} onClick={() => setSchedule(!schedule)}>{schedule ? "Hide schedule" : "Schedule unfinished videos"}</Button></section>
    {result?.message && <p role="status">{result.message}</p>}{result?.plan && <ScheduleView plan={result.plan} settings={settings}/>}</>;
}
export function Collections() {
  const {library,updateCollections,ready,notice} = useStudySource();
  const [id,setId] = useState("");
  const [name,setName] = useState("");
  const collection = library.collections.find(c => c.id === id) ?? library.collections[0];
  return <div className="plan-shell"><header className="plan-intro"><h1>Learning collections</h1><p>Organize selected videos from your playlists on this device.</p></header>
    {notice && <p role="status">{notice}</p>}
    <div className="study-tools"><form className="panel study-tools" onSubmit={e => { e.preventDefault(); if (!name.trim()) return;
      const c = {id:crypto.randomUUID(),name:name.trim(),items:[],speed:library.speed}; updateCollections(list => [...list,c]); setId(c.id); setName(""); }}>
      <label>New collection name<input className="calc-field" maxLength={120} required value={name} onChange={e => setName(e.target.value)}/></label>
      <Button type="submit" disabled={!ready || !name.trim()}>Create collection</Button></form>
      {collection && <><label>Open collection<select className="calc-field" value={collection.id} onChange={e => setId(e.target.value)}>{library.collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <Editor key={collection.id} collection={collection}/></>}</div></div>;
}
