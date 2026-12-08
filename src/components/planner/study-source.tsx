"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type SetStateAction } from "react";
import { DEMO_PLAYLIST } from "@/constants/demo";
import { readShare, type Collection } from "@/lib/productivity";
import { updateProgress } from "@/lib/progress";
import { BACKUP_LIMIT, emptyLibrary, exportProgress, newRecord, PREVIEW_TTL, previewThumbnail, prunePreviews, readLibrary, STORAGE_KEY, STORAGE_LIMIT,
  type Library, type SavedPlaylist } from "@/lib/progress-store";
import { localToday, type PlanSettings } from "@/lib/study-plan";
import { loadPlaylist } from "@/services/client-playlist";
import type { Lesson, Playlist } from "@/types/playlist";

function useSourceState() {
  const [playlist, load] = useState<Playlist | null>(DEMO_PLAYLIST);
  const [comparisonPlaylists, setComparisonPlaylists] = useState<Playlist[]>([]);
  const [library, setLibrary] = useState(emptyLibrary);
  const [ready, setReady] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const [notice, setNotice] = useState("");
  const current = useRef(library);
  const restore = useRef<AbortController | null>(null);
  const snapshot = useRef<string | null | undefined>(undefined);
  const initialized = useRef(false);
  const unreadable = useRef(false);
  const unsaved = useRef(false);
  const pendingWrite = useRef<(() => void) | null>(null);

  function commit(change: (previous: Library) => Library, replaceUnreadable = false) {
    const data = prunePreviews(change(current.current), Date.now());
    const raw = JSON.stringify(data);
    if (raw.length > BACKUP_LIMIT && exportProgress(data).length > BACKUP_LIMIT) {
      setNotice("This edit exceeds the backup size limit. Your previous changes are intact. Export from History and free space before adding more data.");
      return;
    }
    current.current = data;
    setLibrary(data);
    unsaved.current = true;
    if (replaceUnreadable) unreadable.current = false;
    function write() {
      if (unreadable.current) {
        setNotice("Your existing history could not be read. This tab's changes can be exported from History. Use Import progress or Clear history to replace the unreadable copy.");
        return;
      }
      if (snapshot.current === undefined || raw.length > STORAGE_LIMIT) throw new Error("Storage unavailable");
      if (localStorage.getItem(STORAGE_KEY) !== snapshot.current) {
        setNotice("Another tab changed your history. Your edits are in this tab only. Export them from History before reloading the saved copy.");
        return;
      }
      localStorage.setItem(STORAGE_KEY, raw);
      snapshot.current = raw;
      unsaved.current = false;
      setNotice("");
    }
    function failed() {
      pendingWrite.current = null;
      setNotice("Changes are in this tab only. Browser storage is unavailable or full. Export a backup from History before closing.");
    }
    // A busy tab may hold the lock while someone types. Retain only the newest snapshot.
    const alreadyQueued = pendingWrite.current !== null;
    pendingWrite.current = write;
    if (alreadyQueued) return;
    function flush() {
      const latest = pendingWrite.current;
      pendingWrite.current = null;
      try { latest?.(); } catch { failed(); }
    }
    try {
      if (navigator.locks) void navigator.locks.request(STORAGE_KEY, flush).catch(failed);
      else flush();
    } catch {
      failed();
    }
  }

  function remember(data: Library, next: Playlist, activate: boolean): Library {
    const now = Date.now();
    const previous = data.records[next.id] ?? newRecord(next.id, now);
    const entry = { ...previous, accessed: activate ? now : previous.accessed };
    const seconds = next.videos.reduce((sum, video) => sum + (video.durationSeconds ?? 0), 0);
    const completed = next.videos.filter(video => entry.progress[video.id]?.done).length;
    return {
      ...data, active: activate ? next.id : data.active, records: { ...data.records, [next.id]: entry },
      previews: { ...data.previews, [next.id]: {
        title: next.title.slice(0, 500), thumbnail: previewThumbnail.safeParse(next.thumbnail).data ?? null, seconds,
        entries: next.videos.length, completed, fetched: now,
      } },
    };
  }

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      try {
        const loaded = readLibrary(localStorage, Date.now());
        snapshot.current = loaded.snapshot;
        unreadable.current = loaded.issue === "invalid";
        current.current = loaded.data;
        setLibrary(loaded.data);
        if (loaded.cleanup) commit(data => data);
        if (loaded.issue === "invalid") setNotice("Saved data could not be read. Restore a backup or clear the unreadable copy in History.");
        if (loaded.issue === "unavailable") setNotice("Browser storage is unavailable. Changes will only last in this tab.");
      } catch { setNotice("Browser storage is unavailable. Changes will only last in this tab."); }
    }
    const shared = window.location.pathname === "/" ? readShare(window.location.hash) : undefined;
    if (shared === null) setNotice("This shared selection is invalid.");
    const id = shared?.playlist ?? current.current.active;
    function applyShared(next: Playlist) {
      if (!shared) return;
      commit(data => {
        const base = remember(data, next, true);
        return { ...base, records: { ...base.records, [next.id]: { ...base.records[next.id], speed: shared.speed, selected: shared.selected, overrides: shared.overrides } } };
      });
      window.history.replaceState(window.history.state,"",window.location.pathname + window.location.search);
    }
    setReady(true);
    if (id === null) load(null);
    if (!id || id === DEMO_PLAYLIST.id) { if (shared) applyShared(DEMO_PLAYLIST); return; }
    const controller = new AbortController();
    restore.current = controller;
    load(null);
    setRestoring(true);
    loadPlaylist(id, controller.signal).then(next => {
      if (controller.signal.aborted || (!shared && !current.current.records[id])) return;
      load(next);
      if (shared) applyShared(next); else commit(data => remember(data, next, true));
    }).catch(() => {
      if (!controller.signal.aborted) setRestoreError("Could not reopen your last playlist. Retry its ID or reopen it from History.");
    }).finally(() => { if (!controller.signal.aborted) setRestoring(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function synchronize(event: StorageEvent) {
      if ((event.key !== STORAGE_KEY && event.key !== null) || unsaved.current) return;
      try {
        const loaded = readLibrary(localStorage, Date.now());
        if (loaded.issue || loaded.snapshot === snapshot.current) return;
        const previous = current.current;
        current.current = loaded.data;
        snapshot.current = loaded.snapshot;
        unreadable.current = false;
        setLibrary(loaded.data);
        load(open => open && previous.records[open.id] && !loaded.data.records[open.id] ? null : open);
      } catch { /* Keep the tab's copy if browser storage becomes unavailable. */ }
    }
    const warnIfUnsaved = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener("storage", synchronize);
    window.addEventListener("beforeunload", warnIfUnsaved);
    return () => {
      window.removeEventListener("storage", synchronize);
      window.removeEventListener("beforeunload", warnIfUnsaved);
    };
  }, []);

  useEffect(() => {
    const expire = () => {
      if (prunePreviews(current.current, Date.now()) !== current.current) commit(data => data);
    };
    const next = Math.min(...Object.values(library.previews).map(value => value.fetched + PREVIEW_TTL));
    const timer = Number.isFinite(next) ? window.setTimeout(expire, Math.max(0, next - Date.now())) : undefined;
    window.addEventListener("focus", expire);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", expire); };
  }, [library.previews]);

  useEffect(() => {
    const follow = () => { if ((location.pathname === "/" && location.hash.startsWith("#plan=")) || (location.pathname === "/compare" && location.hash.startsWith("#compare="))) location.reload(); };
    window.addEventListener("hashchange",follow);
    return () => window.removeEventListener("hashchange",follow);
  },[]);
  const record = playlist ? library.records[playlist.id] : undefined;
  const selected = useMemo(() => {
    const saved = record?.selected ? new Set(record.selected) : null;
    return new Set((playlist?.videos ?? []).filter(video => !saved || saved.has(video.id)).map(video => video.id));
  }, [playlist, record?.selected]);
  const overrides = useMemo(() => new Map(Object.entries(record?.overrides ?? {})), [record?.overrides]);
  const speed = record?.speed ?? library.speed;

  function cancelRestore() {
    restore.current?.abort();
    setRestoring(false);
    setRestoreError("");
  }
  function setPlaylist(next: Playlist | null) {
    cancelRestore();
    load(next);
    if (next) commit(data => remember(data, next, true));
    else if (current.current.active !== null) commit(data => ({ ...data, active: null }));
  }
  function refreshPreview(next: Playlist) {
    if (current.current.active === next.id || playlist?.id === next.id) { cancelRestore(); load(next); }
    commit(data => remember(data, next, false));
  }
  function editActive(edit: (entry: SavedPlaylist) => SavedPlaylist, defaultSpeed?: number) {
    if (!playlist) return;
    commit(data => {
      const present = Object.hasOwn(data.records, playlist.id);
      const base = present ? data : remember(data, playlist, true);
      const entry = edit(base.records[playlist.id]);
      const preview = base.previews[entry.id];
      const previews = preview && entry.progress !== base.records[entry.id].progress
        ? { ...base.previews, [entry.id]: { ...preview, completed: playlist.videos.filter(video => entry.progress[video.id]?.done).length } }
        : base.previews;
      return { ...base, speed: defaultSpeed ?? base.speed, previews, records: { ...base.records, [entry.id]: entry } };
    });
  }
  function setSelected(action: SetStateAction<Set<string>>) {
    editActive(entry => ({
      ...entry, selected: [...(typeof action === "function" ? action(selected) : action)],
    }));
  }
  function updateOverride(id: string, value: number | null) {
    editActive(entry => {
      const next = { ...entry.overrides };
      if (value === null) delete next[id];
      else next[id] = value;
      return { ...entry, overrides: next };
    });
  }
  function changeProgress(videos: readonly Lesson[], action: "watch" | "unwatch" | "partial", seconds?: number) {
    editActive(entry => updateProgress(entry, videos, action, localToday(new Date()), seconds));
  }
  function toggleTarget(date: string) {
    editActive(entry => {
      const day = entry.activity[date] ?? { seconds: 0, videos: 0, target: false };
      return { ...entry, activity: { ...entry.activity, [date]: { ...day, target: !day.target } } };
    });
  }
  function resetProgress() {
    editActive(entry => ({ ...entry, progress: {}, resume: undefined, activity: {} }));
  }
  function renameOrFavorite(id: string, patch: Pick<Partial<SavedPlaylist>, "name" | "favorite">) {
    commit(data => ({ ...data, records: { ...data.records, [id]: { ...data.records[id], ...patch } } }));
  }
  function deleteSaved(id: string) {
    if (current.current.active === id) { cancelRestore(); load(DEMO_PLAYLIST); }
    commit(data => {
      const records = { ...data.records };
      delete records[id];
      return { ...data, records, active: data.active === id ? undefined : data.active };
    });
  }
  function replaceLibrary(next: Library) {
    cancelRestore();
    load(DEMO_PLAYLIST);
    commit(() => ({ ...next, active: undefined }), true);
  }
  function clearHistory() {
    replaceLibrary({ ...emptyLibrary(), speed: library.speed, planner: library.planner });
  }
  return { playlist, setPlaylist, selected, setSelected, overrides, updateOverride, speed, comparisonPlaylists, setComparisonPlaylists,
    setSpeed: (value: number) => editActive(entry => ({ ...entry, speed: value }), value),
    plannerSettings: library.planner, setPlannerSettings: (planner: PlanSettings) => commit(data => ({ ...data, planner })),
    updateCollections: (change: (list: Collection[]) => Collection[]) => commit(data => ({ ...data, collections: change(data.collections) })),
    annotate: (id: string, note: string, stamps: number[]) => editActive(entry => ({ ...entry, annotations: { ...entry.annotations, [id]: { note, stamps } } })),
    library, record, ready, restoring, restoreError, notice, cancelRestore, refreshPreview, renameOrFavorite,
    deleteSaved, replaceLibrary, clearHistory, changeProgress, toggleTarget, resetProgress,
  };
}

const Context = createContext<ReturnType<typeof useSourceState> | null>(null);
export function StudySource({ children }: { children: React.ReactNode }) {
  return <Context.Provider value={useSourceState()}>{children}</Context.Provider>;
}
export function useStudySource() {
  const source = useContext(Context);
  if (!source) throw new Error("Study source provider is required.");
  return source;
}
