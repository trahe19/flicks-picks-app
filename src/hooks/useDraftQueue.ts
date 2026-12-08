"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

/**
 * Draft queue that survives page reloads.
 *
 * The queue is personal and only matters during one draft, so it lives in the
 * browser (localStorage), keyed by draft + user — no database round-trips.
 * Storage can be unavailable (private mode, quota, disabled), so every access
 * is wrapped and falls back to an in-memory copy for this page view.
 *
 * useSyncExternalStore keeps server and client HTML identical (the server
 * snapshot is always an empty queue) and keeps open tabs in sync.
 */

const STORAGE_PREFIX = "flickspicks:draft-queue";
const CHANGE_EVENT = "flickspicks:draft-queue-change";
const EMPTY = "[]";

/** Used only when localStorage throws. */
const memoryFallback = new Map<string, string>();

function storageKey(draftId: string, userId: string) {
  return `${STORAGE_PREFIX}:${draftId}:${userId}`;
}

function readRaw(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? memoryFallback.get(key) ?? EMPTY;
  } catch {
    return memoryFallback.get(key) ?? EMPTY;
  }
}

function writeRaw(key: string, ids: string[]) {
  const value = JSON.stringify(ids);
  try {
    if (ids.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    memoryFallback.delete(key);
  } catch {
    if (ids.length === 0) memoryFallback.delete(key);
    else memoryFallback.set(key, value);
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function parseIds(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

interface UseDraftQueueOptions {
  draftId: string;
  userId: string;
  /** Once the draft is over the saved queue is useless, so it gets cleared. */
  isDraftOver: boolean;
}

export function useDraftQueue({ draftId, userId, isDraftOver }: UseDraftQueueOptions) {
  const key = storageKey(draftId, userId);

  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => EMPTY,
  );

  const queue = useMemo(
    () => (isDraftOver ? new Set<string>() : new Set(parseIds(raw))),
    [raw, isDraftOver],
  );

  // Clean up the saved queue once the draft has finished.
  useEffect(() => {
    if (isDraftOver && raw !== EMPTY) writeRaw(key, []);
  }, [isDraftOver, raw, key]);

  // Order is kept: the first queued movie is the auto-pick fallback.
  const toggle = useCallback(
    (movieId: string) => {
      const ids = parseIds(readRaw(key));
      writeRaw(
        key,
        ids.includes(movieId) ? ids.filter((id) => id !== movieId) : [...ids, movieId],
      );
    },
    [key],
  );

  const remove = useCallback(
    (movieId: string) => {
      const ids = parseIds(readRaw(key));
      if (ids.includes(movieId)) writeRaw(key, ids.filter((id) => id !== movieId));
    },
    [key],
  );

  return { queue, toggle, remove };
}
