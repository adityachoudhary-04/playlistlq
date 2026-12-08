export type EmbeddedPlayer = {
  destroy(): void; getCurrentTime(): number; getAvailablePlaybackRates(): number[]; getPlaybackRate(): number; setPlaybackRate(rate: number): void;
};
export type PlayerOptions = {
  videoId: string; playerVars: { origin: string; start: number; playsinline: number };
  events: { onReady(event: { target: EmbeddedPlayer }): void; onStateChange(event: { data: number; target: EmbeddedPlayer }): void;
    onPlaybackRateChange(event: {data: number}): void; onError(): void };
};
type Api = { Player: new (element: HTMLElement, options: PlayerOptions) => EmbeddedPlayer };
declare global { interface Window { YT?: Api; onYouTubeIframeAPIReady?: () => void } }
let loading: Promise<Api> | undefined;
export function loadIframeApi(): Promise<Api> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (loading) return loading;
  loading = new Promise<Api>((resolve,reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    const script = document.createElement("script");
    const fail = () => { clearTimeout(timeout); script.remove(); window.onYouTubeIframeAPIReady = previous; reject(new Error("YouTube player could not load.")); };
    const timeout = setTimeout(fail,15000);
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (!window.YT?.Player) { fail(); return; }
      clearTimeout(timeout);
      window.onYouTubeIframeAPIReady = previous;
      resolve(window.YT);
    };
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}
export function playerProgress(state: number, position: number, length: number | null) {
  if (state === 0) return { action: "watch" as const, seconds: 0 };
  if (state !== 2 || length === null || !Number.isFinite(position) || position <= 0) return null;
  return { action: "partial" as const, seconds: Math.min(position,length) };
}
