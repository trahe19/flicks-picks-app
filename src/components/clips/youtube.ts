"use client";

/** Minimal YouTube IFrame Player API loader (one script for the whole page). */
export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  mute(): void;
  unMute(): void;
  destroy(): void;
  getPlayerState?(): number;
  loadVideoById?(o: { videoId: string; startSeconds?: number }): void;
  cueVideoById?(o: { videoId: string; startSeconds?: number }): void;
  setPlaybackRate?(r: number): void;
  setVolume?(v: number): void;
}

type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, number | string>;
      events?: { onReady?: (e: { target: YTPlayer }) => void; onStateChange?: (e: { data: number; target: YTPlayer }) => void };
    }
  ) => YTPlayer;
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let loading: Promise<YTNamespace> | null = null;

/** Player methods YouTube only attaches once the player has connected (onReady). */
const LATE_METHODS = new Set(["playVideo", "pauseVideo", "seekTo", "getCurrentTime", "getDuration", "mute", "unMute", "getPlayerState", "loadVideoById", "cueVideoById", "setPlaybackRate", "setVolume", "isMuted", "setOption", "unloadModule"]);

/**
 * A YT.Player that's safe to call before it's ready. YouTube adds getCurrentTime, seekTo and the rest
 * only after the player connects, which on iPhones (slow networks, Low Power Mode, background tabs)
 * can take seconds; calling one sooner threw "getCurrentTime is not a function" and stopped edits
 * from playing. Until then they do nothing (times read as 0).
 */
function safeNamespace(yt: YTNamespace): YTNamespace {
  const Raw = yt.Player;
  function SafePlayer(this: unknown, el: HTMLElement, opts: ConstructorParameters<YTNamespace["Player"]>[1]) {
    const player = new Raw(el, opts);
    return new Proxy(player as object, {
      get(target, key) {
        const value = Reflect.get(target, key);
        if (typeof value === "function") return value.bind(target);
        if (value === undefined && typeof key === "string" && LATE_METHODS.has(key)) return key === "getCurrentTime" || key === "getDuration" ? () => 0 : () => undefined;
        return value;
      },
    }) as YTPlayer;
  }
  return { ...yt, Player: SafePlayer as unknown as YTNamespace["Player"] };
}
let safe: YTNamespace | null = null;
const wrap = (yt: YTNamespace) => (safe ??= safeNamespace(yt));

export function loadYouTube(): Promise<YTNamespace> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.YT?.Player) return Promise.resolve(wrap(window.YT));
  if (loading) return loading;
  loading = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(wrap(window.YT!));
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    document.head.appendChild(s);
  });
  return loading;
}

export const ytThumb = (key: string) => `https://i.ytimg.com/vi/${key}/hqdefault.jpg`;
