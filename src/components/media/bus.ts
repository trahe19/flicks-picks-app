"use client";

import { useEffect, type RefObject } from "react";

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
