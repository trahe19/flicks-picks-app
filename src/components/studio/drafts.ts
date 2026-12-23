"use client";

import type { ClipTrack } from "@/services/clip.service";
import type { EditLayer, EditSegment } from "@/services/studio.service";

/**
 * Studio drafts live on this device: the edit itself in localStorage, a voiceover recording in
 * IndexedDB (too big for localStorage). Saved after every change, and again when the page hides.
 */
export interface StudioDraft {
  id: string;
  updatedAt: number;
  title: string;
  caption: string;
  segments: EditSegment[];
  track: ClipTrack | null;
  fx: { rate: number; reverb: number; bass: number; volume: number; start?: number };
  layers?: EditLayer[];
  clipVolume: number;
  voiceVolume: number;
  hasVoice: boolean;
}

const LIST = "studio-drafts-v1";
const CURRENT = "studio-current-draft";

export function listDrafts(): StudioDraft[] {
  try {
    const all = JSON.parse(localStorage.getItem(LIST) ?? "[]") as StudioDraft[];
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveDraft(d: StudioDraft) {
  try {
    const rest = listDrafts().filter((x) => x.id !== d.id);
    localStorage.setItem(LIST, JSON.stringify([d, ...rest].slice(0, 30)));
    localStorage.setItem(CURRENT, d.id);
  } catch {
    /* storage full or blocked */
  }
}

export function deleteDraft(id: string) {
  try {
    localStorage.setItem(LIST, JSON.stringify(listDrafts().filter((x) => x.id !== id)));
    if (localStorage.getItem(CURRENT) === id) localStorage.removeItem(CURRENT);
  } catch {
    /* ignore */
  }
  void deleteVoice(id);
}

export const currentDraftId = () => {
  try {
    return localStorage.getItem(CURRENT);
  } catch {
    return null;
  }
};
export const clearCurrent = () => {
  try {
    localStorage.removeItem(CURRENT);
  } catch {
    /* ignore */
  }
};

// ── Voiceovers in IndexedDB ─────────────────────────────────────────────
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("flickspicks-studio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("voices");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function saveVoice(id: string, blob: Blob | null): Promise<void> {
  try {
    const d = await db();
    await new Promise<void>((resolve) => {
      const tx = d.transaction("voices", "readwrite");
      if (blob) tx.objectStore("voices").put(blob, id);
      else tx.objectStore("voices").delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* IndexedDB unavailable */
  }
}
export async function loadVoice(id: string): Promise<Blob | null> {
  try {
    const d = await db();
    return await new Promise((resolve) => {
      const req = d.transaction("voices").objectStore("voices").get(id);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
const deleteVoice = (id: string) => saveVoice(id, null);
