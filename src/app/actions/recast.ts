"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createRecast, searchActors, setCaption, type ActorHit, type RecastSwap } from "@/services/recast.service";
import { createClip, searchTracks, type ClipTrack } from "@/services/clip.service";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}

const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

export async function searchActorsAction(q: string): Promise<ActorHit[]> {
  try {
    return await searchActors(q);
  } catch {
    return [];
  }
}

export async function createRecastAction(movieId: string, swaps: RecastSwap[], caption: string): Promise<{ id?: string; error?: string }> {
  try {
    const id = await createRecast(await me(), movieId, swaps, caption);
    revalidatePath("/lobby");
    return { id };
  } catch (e) {
    return fail(e, "Couldn't post your recast.");
  }
}

export async function setCaptionAction(kind: "rating" | "post", id: string, text: string): Promise<{ error?: string }> {
  try {
    await setCaption(await me(), kind, id, text);
    revalidatePath("/lobby");
    revalidatePath(`/r/${id}`);
    return {};
  } catch (e) {
    return fail(e, "Couldn't save the caption.");
  }
}

export async function searchTracksAction(q: string) {
  try {
    return await searchTracks(q);
  } catch {
    return { tracks: [], configured: true };
  }
}

export async function createClipAction(input: { movieId: string; videoKey: string; start: number; end: number; track: ClipTrack | null; caption: string }): Promise<{ id?: string; error?: string }> {
  try {
    const id = await createClip(await me(), input);
    revalidatePath("/lobby");
    return { id };
  } catch (e) {
    return fail(e, "Couldn't post your clip.");
  }
}
