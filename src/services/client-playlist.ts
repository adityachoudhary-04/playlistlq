import type { Playlist } from "../types/playlist";

export class PlaylistLookupError extends Error {
  constructor(message: string, readonly retry: boolean) { super(message); }
}

const previewLifetime = 10 * 60_000;
const recentPlaylists = new Map<string, { playlist: Playlist; expires: number }>();

export async function loadPlaylist(id: string, signal?: AbortSignal, { reuse = false } = {}): Promise<Playlist> {
  const now = Date.now();
  const recent = recentPlaylists.get(id);
  if (reuse && recent && recent.expires > now && !signal?.aborted) return recent.playlist;
  const res = await fetch("/api/playlist?input=" + encodeURIComponent(id), { signal, cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw new PlaylistLookupError(data.error?.message ?? "Live lookup failed. Please retry.", res.status >= 500 || res.status === 429);
  for (const [key, entry] of recentPlaylists) {
    if (entry.expires <= now || key === id) recentPlaylists.delete(key);
  }
  if (recentPlaylists.size >= 6) recentPlaylists.delete(recentPlaylists.keys().next().value!);
  recentPlaylists.set(id, { playlist: data.playlist, expires: now + previewLifetime });
  return data.playlist;
}
