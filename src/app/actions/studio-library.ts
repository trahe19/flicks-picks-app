"use server";

import { createClient } from "@/lib/supabase/server";
import { deleteSaved, listSaved, popularClips, popularSongs, saveItem, type PopularClip, type SavedItem } from "@/services/studio-library.service";
import type { ClipTrack } from "@/services/clip.service";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to save clips and songs.");
  return user.id;
}
const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

export async function savedListAction(): Promise<{ items: SavedItem[]; error?: string }> {
  try {
    return { items: await listSaved(await me()) };
  } catch (e) {
    return { items: [], ...fail(e, "Couldn't load your saved clips.") };
  }
}

export async function saveItemAction(kind: "clip" | "sound", value: unknown): Promise<{ item?: SavedItem; error?: string }> {
  try {
    return { item: await saveItem(await me(), kind, value) };
  } catch (e) {
    return fail(e, "Couldn't save that.");
  }
}

export async function deleteSavedAction(id: string): Promise<{ error?: string }> {
  try {
    await deleteSaved(await me(), id);
    return {};
  } catch (e) {
    return fail(e, "Couldn't remove that.");
  }
}

/** Songs FlicksPicks members are using most (shown at the top of Trending). */
export async function popularSongsAction(): Promise<ClipTrack[]> {
  return popularSongs().catch(() => []);
}

export async function popularClipsAction(): Promise<PopularClip[]> {
  return popularClips().catch(() => []);
}
