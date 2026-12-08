import { z } from "zod";

const hosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be"]);
const opaqueId = /^[A-Za-z0-9_-]{10,128}$/;
const shortId = /^(?:LL|WL|HL|FL|RDMM)$/;
const validId = (value: string) => (opaqueId.test(value) || shortId.test(value)) && !Object.hasOwn(Object.prototype, value) && value !== "prototype";

export const playlistInput = z.string().trim().max(2048).transform((value, ctx) => {
  if (validId(value)) return value;
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    const list = url.searchParams.getAll("list");
    const validPath = url.hostname.endsWith("youtu.be")
      ? /^\/[\w-]+\/?$/.test(url.pathname)
      : /^\/(playlist|watch)\/?$/.test(url.pathname) || /^\/(shorts|live|embed)\/[\w-]+\/?$/.test(url.pathname);
    if (["https:", "http:"].includes(url.protocol) && !url.port && !url.username && !url.password &&
        hosts.has(url.hostname) && validPath && list.length === 1 && validId(list[0])) return list[0];
  } catch { /* Invalid absolute URL. */ }
  ctx.addIssue({ code: "custom", message: "Enter a YouTube playlist ID or a YouTube link containing list=." });
  return z.NEVER;
});
