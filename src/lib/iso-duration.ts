/** YouTube returns ISO day/time durations. Calendar months and years have no fixed length. */
export function parseIsoDuration(value?: string): number | null {
  if (!value || value.endsWith("T")) return null;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(value);
  if (!match || !match.slice(1).some(Boolean)) return null;
  const [, days, hours, minutes, seconds] = match;
  const total = Number(days || 0) * 86400 + Number(hours || 0) * 3600 + Number(minutes || 0) * 60 + Number(seconds || 0);
  return Number.isFinite(total) && total <= Number.MAX_SAFE_INTEGER ? total : null;
}
