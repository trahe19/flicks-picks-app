"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createRecast, searchActors, setCaption, type ActorHit, type RecastSwap } from "@/services/recast.service";
import { createClip, movieVideos, searchTracks, type ClipTrack } from "@/services/clip.service";
import { createEdit, searchStudioMovies, studioStills, type EditData, type StudioStill, searchMovieScenes } from "@/services/studio.service";
import { friendPosted } from "@/services/notifications.service";
import { after } from "next/server";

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
    const uid = await me();
    const id = await createRecast(uid, movieId, swaps, caption);
    after(() => friendPosted(uid, id, "posted a recast"));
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
    const uid = await me();
    const id = await createClip(uid, input);
    after(() => friendPosted(uid, id, "posted a new clip"));
    revalidatePath("/lobby");
    return { id };
  } catch (e) {
    return fail(e, "Couldn't post your clip.");
  }
}

export async function searchStudioMoviesAction(q: string) {
  try {
    return await searchStudioMovies(q);
  } catch {
    return [];
  }
}

/** A movie's official stills and posters for photo edits. */
export async function studioStillsAction(tmdbId: number): Promise<StudioStill[]> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return [];
  return studioStills(tmdbId).catch(() => []);
}

export async function movieVideosAction(tmdbId: number) {
  try {
    return await movieVideos(tmdbId);
  } catch {
    return [];
  }
}

export async function sceneSearchAction(title: string, year: string | null, q: string) {
  try {
    return await searchMovieScenes(title, year, q);
  } catch {
    return { configured: true, scenes: [], problem: "other" as const };
  }
}

export async function vibeTracksAction(q: string, vibe: string) {
  try {
    return await searchTracks(q, vibe);
  } catch {
    return { tracks: [], configured: true };
  }
}

export async function createEditAction(data: EditData, caption: string): Promise<{ id?: string; error?: string }> {
  try {
    const uid = await me();
    const id = await createEdit(uid, data, caption);
    after(() => friendPosted(uid, id, "posted a new edit"));
    revalidatePath("/lobby");
    return { id };
  } catch (e) {
    return fail(e, "Couldn't post your edit.");
  }
}

/** The signed-in user's id (the Studio uploads voiceovers into a folder named after it). */
export async function myIdAction(): Promise<string | null> {
  try {
    return await me();
  } catch {
    return null;
  }
}

/** The draft room's music: cinematic, royalty-free tracks with credits. */
export async function draftMusicAction(): Promise<ClipTrack[]> {
  const { draftMusic } = await import("@/services/clip.service");
  return draftMusic().catch(() => []);
}
