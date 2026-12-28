"use client";

import { createClient } from "@/lib/supabase/client";
import type { ClipTrack } from "@/services/clip.service";
import type { EditLayer, EditSegment } from "@/services/studio.service";

/**
 * Studio drafts: kept on this device (localStorage, so they open instantly and work offline) and
 * saved to your account, so the same drafts show on your phone and laptop. The newest copy of a
 * draft wins. A voiceover recording stays on the device it was recorded on (IndexedDB).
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
  /** The cover you picked for the Lobby. */
  cover?: string | null;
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

function writeLocal(all: StudioDraft[]) {
  try {
    localStorage.setItem(LIST, JSON.stringify(all.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 30)));
  } catch {
    /* storage full or blocked */
  }
}

export function saveDraft(d: StudioDraft) {
  writeLocal([d, ...listDrafts().filter((x) => x.id !== d.id)]);
  try {
    localStorage.setItem(CURRENT, d.id);
  } catch {
    /* ignore */
  }
  void pushRemote(d);
}

// ── Your account's copy ─────────────────────────────────────────────────
// (The table isn't in the generated types yet.)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = () => (createClient() as unknown as { from: (t: string) => any }).from("studio_drafts");
let uid: string | null | undefined;
async function me(): Promise<string | null> {
  if (uid !== undefined) return uid;
  const { data } = await createClient().auth.getUser();
  uid = data.user?.id ?? null;
  return uid;
}

async function pushRemote(d: StudioDraft): Promise<void> {
  try {
    const user = await me();
    if (!user) return;
    await table().upsert({ user_id: user, id: d.id, updated_at: d.updatedAt, data: d }, { onConflict: "user_id,id" });
  } catch {
    /* offline: it goes up with the next save or sync */
  }
}

/**
 * Bring this device and your account in line: newest copy of each draft wins, drafts only one side
 * has are copied to the other. Returns the merged list (newest first).
 */
export async function syncDrafts(): Promise<StudioDraft[]> {
  const local = listDrafts();
  try {
    const user = await me();
    if (!user) return local;
    const { data, error } = await table().select("id, updated_at, data").eq("user_id", user).order("updated_at", { ascending: false }).limit(30);
    if (error) return local;
    const remote = new Map<string, StudioDraft>();
    for (const r of (data ?? []) as Array<{ id: string; updated_at: number; data: StudioDraft }>) remote.set(r.id, { ...r.data, id: r.id, updatedAt: Number(r.updated_at) });
    const merged = new Map<string, StudioDraft>(remote);
    const up: StudioDraft[] = [];
    for (const d of local) {
      const r = remote.get(d.id);
      if (!r || d.updatedAt > r.updatedAt) {
        merged.set(d.id, d);
        up.push(d);
      }
    }
    if (up.length) await table().upsert(up.map((d) => ({ user_id: user, id: d.id, updated_at: d.updatedAt, data: d })), { onConflict: "user_id,id" });
    const all = [...merged.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    writeLocal(all);
    return all;
  } catch {
    return local;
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
  void (async () => {
    try {
      const user = await me();
      if (user) await table().delete().eq("user_id", user).eq("id", id);
    } catch {
      /* ignore */
    }
  })();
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
