"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";
import { addToList, createList, deleteList, moveInList, removeFromList, updateList } from "@/services/lists.service";

async function uid(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function run<T>(fn: (u: string) => Promise<T>, paths: string[] = []): Promise<{ error?: string; data?: T }> {
  const u = await uid();
  if (!u) return { error: "Please sign in." };
  try {
    const data = await fn(u);
    for (const p of paths) revalidatePath(p);
    return { data };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export async function createListAction(title: string, description: string, isPublic: boolean) {
  return run((u) => createList(u, title, description, isPublic), ["/u/me"]);
}

export async function updateListAction(id: string, patch: { title?: string; description?: string | null; is_public?: boolean }) {
  return run((u) => updateList(u, id, patch), [`/lists/${id}`]);
}

export async function deleteListAction(id: string) {
  return run((u) => deleteList(u, id));
}

export async function addToListAction(id: string, input: { movieId?: string; tmdbId?: number }) {
  return run(async (u) => {
    const movieId = input.movieId ?? (input.tmdbId ? await ensureMovieFromTmdb(input.tmdbId) : null);
    if (!movieId) throw new Error("Couldn't find that movie.");
    await addToList(u, id, movieId);
  }, [`/lists/${id}`]);
}

export async function removeFromListAction(id: string, movieId: string) {
  return run((u) => removeFromList(u, id, movieId), [`/lists/${id}`]);
}

export async function moveInListAction(id: string, movieId: string, dir: -1 | 1) {
  return run((u) => moveInList(u, id, movieId, dir), [`/lists/${id}`]);
}
