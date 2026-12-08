const messages = {
  input: [400, "Enter a valid YouTube playlist link or ID."],
  missing: [404, "This playlist is private, unavailable, or could not be found. Check the link or try a public playlist."],
  private: [403, "YouTube denied access to this playlist. Try a public or accessible unlisted playlist."],
  unsupported: [422, "YouTube does not support this playlist through its public API. Try a saved public playlist."],
  credentials: [503, "Live lookup is unavailable because the server's YouTube API key is missing, invalid, or restricted."],
  quota: [503, "The YouTube API quota has been exhausted. Try again after the quota resets."],
  limited: [429, "Too many requests. Please wait a minute before trying again."],
  timeout: [504, "YouTube took too long to respond. Please retry."],
  network: [502, "PlaylistIQ could not reach YouTube. Please retry."],
  upstream: [502, "YouTube returned an incomplete or unexpected response. Please retry."],
  size: [422, "This playlist exceeds the size supported by this deployment."],
} as const;
export type ErrorCode = keyof typeof messages;
export class LookupError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode) {
    super(messages[code][1]);
    this.status = messages[code][0];
  }
}
export function upstreamError(status: number, reasons: string[]) {
  if (reasons.some(r => /quotaExceeded|dailyLimitExceeded/i.test(r))) return new LookupError("quota");
  if (status === 429 || reasons.some(r => /rateLimitExceeded/i.test(r))) return new LookupError("limited");
  if (status === 401 || reasons.some(r => /keyInvalid|accessNotConfigured|ipRefererBlocked|API_KEY|SERVICE_DISABLED|billingNotActive/i.test(r))) return new LookupError("credentials");
  if (status === 404 || reasons.includes("playlistNotFound")) return new LookupError("missing");
  if (reasons.includes("playlistOperationUnsupported")) return new LookupError("unsupported");
  if (status === 403) return new LookupError("private");
  return new LookupError("upstream");
}
