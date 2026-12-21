/** User lists ("Best heist movies", "2026 horror ranked"). SERVER-ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserListRow } from "@/types/database";

export const MAX_LIST_ITEMS = 100;

export interface ListSummary {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  is_public: boolean;
  count: number;
  posters: string[];
  updated_at: string;
}

export interface ListDetail extends ListSummary {
  owner: string;
  items: Array<{ movie_id: string; title: string; poster_url: string | null; release_date: string | null; note: string | null; position: number }>;
}

export async function getLists(userId: string, viewerId: string | null): Promise<ListSummary[]> {
  const admin = createAdminClient();
  let q = admin
    .from("user_lists")
    .select("id, user_id, title, description, is_public, updated_at, user_list_items(position, movies(poster_url))")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (viewerId !== userId) q = q.eq("is_public", true);
  const { data } = await q;
  type R = Omit<ListSummary, "count" | "posters"> & { user_list_items: Array<{ position: number; movies: { poster_url: string | null } | null }> };
  return ((data ?? []) as unknown as R[]).map(({ user_list_items, ...l }) => ({
    ...l,
    count: user_list_items.length,
    posters: [...user_list_items].sort((a, b) => a.position - b.position).map((i) => i.movies?.poster_url).filter((x): x is string => !!x).slice(0, 4),
  }));
}

export async function getList(id: string, viewerId: string | null): Promise<ListDetail | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("user_lists")
    .select("id, user_id, title, description, is_public, updated_at, profiles(display_name), user_list_items(movie_id, note, position, movies(title, poster_url, release_date))")
    .eq("id", id)
    .maybeSingle();
  type R = Omit<ListDetail, "owner" | "items" | "count" | "posters"> & {
    profiles: { display_name: string } | null;
    user_list_items: Array<{ movie_id: string; note: string | null; position: number; movies: { title: string; poster_url: string | null; release_date: string | null } | null }>;
  };
  const l = data as unknown as R | null;
  if (!l || (!l.is_public && l.user_id !== viewerId)) return null;
  const items = [...l.user_list_items]
    .sort((a, b) => a.position - b.position)
    .map((i) => ({ movie_id: i.movie_id, title: i.movies?.title ?? "Movie", poster_url: i.movies?.poster_url ?? null, release_date: i.movies?.release_date ?? null, note: i.note, position: i.position }));
  return {
    id: l.id,
    user_id: l.user_id,
    title: l.title,
    description: l.description,
    is_public: l.is_public,
    updated_at: l.updated_at,
    owner: l.profiles?.display_name ?? "Critic",
    items,
    count: items.length,
    posters: items.map((i) => i.poster_url).filter((x): x is string => !!x).slice(0, 4),
  };
}

async function own(admin: ReturnType<typeof createAdminClient>, listId: string, userId: string) {
  const { data } = await admin.from("user_lists").select("user_id").eq("id", listId).maybeSingle();
  if (data?.user_id !== userId) throw new Error("That's not your list.");
}

const touch = (admin: ReturnType<typeof createAdminClient>, id: string) => admin.from("user_lists").update({ updated_at: new Date().toISOString() }).eq("id", id);

export async function createList(userId: string, title: string, description: string | null, isPublic: boolean): Promise<string> {
  const t = title.trim().slice(0, 100);
  if (!t) throw new Error("Give your list a title.");
  const { data, error } = await createAdminClient()
    .from("user_lists")
    .insert({ user_id: userId, title: t, description: description?.trim().slice(0, 500) || null, is_public: isPublic })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Couldn't create the list.");
  return data.id;
}

export async function updateList(userId: string, id: string, patch: { title?: string; description?: string | null; is_public?: boolean }) {
  const admin = createAdminClient();
  await own(admin, id, userId);
  const p: Partial<UserListRow> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) {
    if (!patch.title.trim()) throw new Error("Give your list a title.");
    p.title = patch.title.trim().slice(0, 100);
  }
  if (patch.description !== undefined) p.description = patch.description?.trim().slice(0, 500) || null;
  if (patch.is_public !== undefined) p.is_public = patch.is_public;
  const { error } = await admin.from("user_lists").update(p).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteList(userId: string, id: string) {
  const admin = createAdminClient();
  await own(admin, id, userId);
  await admin.from("user_lists").delete().eq("id", id);
}

export async function addToList(userId: string, id: string, movieId: string, note?: string | null) {
  const admin = createAdminClient();
  await own(admin, id, userId);
  const { data: items } = await admin.from("user_list_items").select("position").eq("list_id", id);
  if ((items?.length ?? 0) >= MAX_LIST_ITEMS) throw new Error(`Lists hold up to ${MAX_LIST_ITEMS} movies.`);
  const next = Math.max(-1, ...(items ?? []).map((i) => i.position)) + 1;
  const { error } = await admin.from("user_list_items").upsert({ list_id: id, movie_id: movieId, position: next, note: note?.slice(0, 280) || null }, { onConflict: "list_id,movie_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  await touch(admin, id);
}

export async function removeFromList(userId: string, id: string, movieId: string) {
  const admin = createAdminClient();
  await own(admin, id, userId);
  await admin.from("user_list_items").delete().eq("list_id", id).eq("movie_id", movieId);
  await touch(admin, id);
}

/** Move one movie up or down a spot. */
export async function moveInList(userId: string, id: string, movieId: string, dir: -1 | 1) {
  const admin = createAdminClient();
  await own(admin, id, userId);
  const { data } = await admin.from("user_list_items").select("movie_id, position").eq("list_id", id).order("position");
  const list = data ?? [];
  const i = list.findIndex((x) => x.movie_id === movieId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((x, k) => admin.from("user_list_items").update({ position: k }).eq("list_id", id).eq("movie_id", x.movie_id)));
  await touch(admin, id);
}
