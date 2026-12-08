import { playlistInput } from "@/services/playlist";
import { fetchPlaylist } from "@/server/youtube/lookup";
import { LookupError } from "@/server/youtube/errors";
import { createLookupStore } from "@/server/youtube/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const store = createLookupStore(id => fetchPlaylist(id, process.env.YOUTUBE_API_KEY ?? ""));

export async function GET(request: Request) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  try {
    const params = new URL(request.url).searchParams.getAll("input");
    const parsed = playlistInput.safeParse(params.length === 1 ? params[0] : null);
    if (!parsed.success) throw new LookupError("input");
    // Vercel overwrites this header. Other hosts use a shared bucket by default.
    const client = process.env.VERCEL === "1" ? request.headers.get("x-vercel-forwarded-for") ?? "shared" : "shared";
    const playlist = await store.lookup(parsed.data, client);
    return Response.json({ playlist }, { headers });
  } catch (cause) {
    const error = cause instanceof LookupError ? cause : new LookupError("upstream");
    if (error.code === "limited" || error.code === "quota") headers.set("Retry-After", "60");
    return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
  }
}
