"use client";

import { useEffect, type RefObject } from "react";

/**
 * One sound at a time. Anything that starts playing (a soundtrack preview, a clip, an edit) claims
 * the speaker, and whatever was playing before stops.
 */
let current: { id: symbol; stop: () => void; el: HTMLMediaElement | null } | null = null;

export function claimSound(stop: () => void, except?: HTMLMediaElement | null): () => void {
  const id = Symbol();
  // Stop whatever was playing before, unless it's this same player starting again (pause → play).
  const same = current && (current.stop === stop || (!!except && current.el === except));
  if (current && !same) current.stop();
  current = { id, stop, el: except ?? null };
  if (typeof document !== "undefined") {
    document.querySelectorAll("audio,video").forEach((el) => {
      if (el !== except && !(el as HTMLMediaElement).paused) (el as HTMLMediaElement).pause();
    });
  }
  return () => {
    if (current?.id === id) current = null;
  };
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
