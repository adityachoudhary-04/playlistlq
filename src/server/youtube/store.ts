import type { Playlist } from "../../types/playlist";
import { LookupError } from "./errors";

const minute = 60_000;
const ttl = 10 * minute;
const maxCacheBytes = 16 * 1024 * 1024;

export function createLookupStore(load: (id: string) => Promise<Playlist>, now = Date.now) {
  const cache = new Map<string, { value: Playlist; expires: number; bytes: number; timer: NodeJS.Timeout }>();
  const pending = new Map<string, Promise<Playlist>>();
  const clients = new Map<string, number>();
  let bytes = 0;
  let windowEnd = 0;
  let lookups = 0;
  let cooldown = 0;

  function forget(id: string) {
    const entry = cache.get(id);
    if (entry) { bytes -= entry.bytes; clearTimeout(entry.timer); cache.delete(id); }
  }

  async function lookup(id: string, client: string): Promise<Playlist> {
    const time = now();
    const cached = cache.get(id);
    if (cached && cached.expires > time) return cached.value;
    if (cached) forget(id);
    const running = pending.get(id);
    if (running) return running;
    if (time < cooldown) throw new LookupError("quota");
    if (time >= windowEnd) { clients.clear(); lookups = 0; windowEnd = time + minute; }
    const count = clients.get(client) ?? 0;
    if (lookups >= 24 || count >= 8 || pending.size >= 4) throw new LookupError("limited");
    clients.set(client, count + 1);
    lookups++;
    const task = load(id).then(value => {
      const size = Buffer.byteLength(JSON.stringify(value));
      // Leave room in Vercel's function response limit for the JSON envelope.
      if (size > 4 * 1024 * 1024) throw new LookupError("size");
      while (cache.size >= 128 || bytes + size > maxCacheBytes) forget(cache.keys().next().value!);
      const timer = setTimeout(() => forget(id), ttl);
      timer.unref();
      bytes += size;
      cache.set(id, { value, expires: now() + ttl, bytes: size, timer });
      return value;
    }).catch((error: unknown) => {
      if (error instanceof LookupError && error.code === "quota") cooldown = now() + minute;
      throw error;
    }).finally(() => pending.delete(id));
    pending.set(id, task);
    return task;
  }
  return { lookup };
}
