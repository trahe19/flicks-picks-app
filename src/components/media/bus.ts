"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * One sound at a time. Anything that starts playing (a soundtrack preview, a clip, an edit, a
 * profile soundtrack) claims the speaker, and whatever was playing before stops. Plain <audio> and
 * <video> elements claim it automatically; YouTube-based players call claimSound themselves.
 * Elements inside a `data-sound-group` container (an edit's own players) don't stop each other.
 */
let current: { id: symbol; stop: () => void; el: HTMLMediaElement | null; group: string | null } | null = null;

const groupOf = (el: Element | null | undefined) => el?.closest("[data-sound-group]")?.getAttribute("data-sound-group") ?? null;

export function claimSound(stop: () => void, except?: HTMLMediaElement | null, group?: string | null, passive = false): () => void {
  const id = Symbol();
  const g = group ?? groupOf(except) ?? null;
  // The same player starting again (pause → play), or another part of the same edit.
  const same = !!current && (current.stop === stop || (!!except && current.el === except) || (!!g && current.group === g));
  if (current && !same) current.stop();
  // A passive claim (the automatic one) never replaces the player's own stop.
  if (!same || !passive) current = { id, stop, el: except ?? null, group: g };
  if (typeof document !== "undefined") {
    document.querySelectorAll("audio,video").forEach((el) => {
      const m = el as HTMLMediaElement;
      if (m !== except && !m.paused && !(g && groupOf(m) === g)) m.pause();
    });
  }
  return () => {
    if (current?.id === id) current = null;
  };
}

// Any <audio>/<video> on the page that starts playing claims the speaker.
if (typeof document !== "undefined") {
  const w = window as unknown as { __fpSoundBus?: boolean };
  if (!w.__fpSoundBus) {
    w.__fpSoundBus = true;
    // Clicking into a video frame (a YouTube trailer or clip) moves focus into it: treat that as
    // it starting to play, and pause it (YouTube's player API) when something else starts.
    window.addEventListener("blur", () => {
      setTimeout(() => {
        const f = document.activeElement;
        if (!(f instanceof HTMLIFrameElement)) return;
        const pauseFrame = () => f.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: [] }), "*");
        claimSound(pauseFrame, null, groupOf(f) ?? `frame:${f.src}`);
      }, 0);
    });
    document.addEventListener(
      "play",
      (e) => {
        const el = e.target as HTMLMediaElement;
        if (el instanceof HTMLMediaElement) claimSound(() => el.pause(), el, groupOf(el), true);
      },
      true,
    );
  }
}

/** Stop everything that's playing (e.g. a trailer just started, which we can't control directly). */
export function stopAllSound(): void {
  current?.stop();
  current = null;
  if (typeof document !== "undefined") document.querySelectorAll("audio,video").forEach((el) => (el as HTMLMediaElement).pause());
}

// Lock the phone, switch apps or tabs: everything stops (music, voiceovers, clips, YouTube players).
// Nothing restarts by itself when you come back; tap play to pick up where you were.
if (typeof document !== "undefined") {
  const w = window as unknown as { __fpHiddenStop?: boolean };
  if (!w.__fpHiddenStop) {
    w.__fpHiddenStop = true;
    const stopHidden = () => {
      if (document.visibilityState !== "hidden") return;
      stopAllSound();
      document.querySelectorAll("iframe").forEach((f) => {
        if (/youtube(-nocookie)?\.com/.test(f.src)) f.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: [] }), "*");
      });
    };
    document.addEventListener("visibilitychange", stopHidden);
    window.addEventListener("pagehide", () => {
      stopAllSound();
    });
  }
}

/** Pause something when it scrolls (mostly) out of view. */
export function useOffscreenPause(ref: RefObject<HTMLElement | null>, pause: () => void, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!enabled) return;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || e.intersectionRatio < 0.25) pause();
    }, { threshold: [0, 0.25] });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, pause, enabled]);
}

/**
 * Feed autoplay, Instagram-style: of the players on screen, the one most in view plays by itself
 * and stops when you scroll past. Browsers only allow sound after the first tap on the page, so
 * until then nothing starts on its own (the next tap anywhere turns autoplay on).
 */
type AutoEntry = { el: HTMLElement; ratio: number; play: () => void; stop: () => void };
const autoEntries = new Set<AutoEntry>();
let autoActive: AutoEntry | null = null;
let autoTimer: ReturnType<typeof setTimeout> | null = null;
function activated(): boolean {
  const ua = typeof navigator !== "undefined" ? navigator.userActivation : undefined;
  return !ua || ua.hasBeenActive;
}
function pickAuto() {
  if (autoTimer) clearTimeout(autoTimer);
  // Settle for a moment so a fast scroll doesn't start every post it passes.
  autoTimer = setTimeout(() => {
    autoTimer = null;
    let best: AutoEntry | null = null;
    for (const e of autoEntries) {
      if (e.ratio < 0.6) continue;
      if (!best || e.ratio > best.ratio + 0.05 || (Math.abs(e.ratio - best.ratio) <= 0.05 && e.el.getBoundingClientRect().top < best.el.getBoundingClientRect().top)) best = e;
    }
    if (best === autoActive) return;
    if (autoActive && autoActive.ratio < 0.6) autoActive.stop();
    autoActive = best;
    if (best && activated()) best.play();
  }, 250);
}
if (typeof document !== "undefined") {
  const w = window as unknown as { __fpAutoplay?: boolean };
  if (!w.__fpAutoplay) {
    w.__fpAutoplay = true;
    // The first tap anywhere turns autoplay on: start whatever's in view (unless the tap was on
    // a player itself, which starts on its own).
    const unlock = (ev: Event) => {
      document.removeEventListener("pointerdown", unlock, true);
      if ((ev.target as HTMLElement)?.closest?.("[data-autoplay]")) return;
      setTimeout(() => {
        if (autoActive && !autoTimer) autoActive.play();
        else pickAuto();
      }, 50);
    };
    document.addEventListener("pointerdown", unlock, true);
  }
}

export function useFeedAutoplay(ref: RefObject<HTMLElement | null>, play: () => void, stop: () => void, enabled = true) {
  const playRef = useRef(play);
  const stopRef = useRef(stop);
  useEffect(() => {
    playRef.current = play;
    stopRef.current = stop;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || typeof IntersectionObserver === "undefined") return;
    const entry: AutoEntry = { el, ratio: 0, play: () => playRef.current(), stop: () => stopRef.current() };
    autoEntries.add(entry);
    const io = new IntersectionObserver(
      ([e]) => {
        entry.ratio = e.isIntersecting ? e.intersectionRatio : 0;
        pickAuto();
      },
      { threshold: [0, 0.3, 0.6, 0.8, 1] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      autoEntries.delete(entry);
      if (autoActive === entry) autoActive = null;
    };
  }, [ref, enabled]);
}
