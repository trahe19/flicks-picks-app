"use client";

import { useSyncExternalStore } from "react";

/**
 * Sound on or off for every player in the feed (like Instagram or TikTok): mute one and the rest
 * stay muted as you scroll, until you turn it back on. Remembered on this device.
 */
let muted = (() => {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem("fp-feed-muted") === "1";
  } catch {
    return false;
  }
})();
const subs = new Set<() => void>();

/** The current setting (for code outside React: a player being set up). */
export function feedMuted(): boolean {
  return muted;
}

export function setFeedMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("fp-feed-muted", m ? "1" : "0");
  } catch {
    /* private mode */
  }
  subs.forEach((f) => f());
}

export function useFeedMuted(): [boolean, (m: boolean) => void] {
  const m = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => muted,
    () => false,
  );
  return [m, setFeedMuted];
}
