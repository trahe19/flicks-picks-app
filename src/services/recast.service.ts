/**
 * Recasts: swap some of a movie's actors for others and share it to the Lobby to see what people
 * think. Saved as a Lobby post (game "recast") so likes, comments and notifications just work.
 * SERVER-ONLY.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { searchPeople, tmdbProfileUrl } from "@/lib/tmdb/client";
import { getCredits } from "@/services/movie-detail.service";
import { friendPosted } from "@/services/notifications.service";

export interface RecastSwap {
  character: string | null;
  from: { name: string; photo: string | null };
  to: { name: string; photo: string | null; tmdb_id: number };
}

export interface RecastData {
  movie_id: string;
  movie_title: string;
  poster_url: string | null;
  backdrop_url: string | null;
  swaps: RecastSwap[];
}

export interface ActorHit {
  tmdb_id: number;
  name: string;
  photo: string | null;
  known_for: string | null;
}

/** Actors by name, most popular first (TMDB). */
export async function searchActors(q: string): Promise<ActorHit[]> {
  const query = q.trim();
  if (query.length < 2) return [];
  const hits = await searchPeople(query);
  return hits
    .filter((h) => !h.known_for_department || h.known_for_department === "Acting")
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 8)
    .map((h) => ({
      tmdb_id: h.id,
      name: h.name,
      photo: h.profile_path ? tmdbProfileUrl(h.profile_path) : null,
      known_for: (h.known_for ?? []).map((k) => k.title ?? k.name).filter(Boolean).slice(0, 2).join(", ") || null,
    }));
}

const clean = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

/** Post a recast. Swaps are checked against the movie's real cast, so only real roles get recast. */
export async function createRecast(userId: string, movieId: string, swaps: RecastSwap[], caption: string | null): Promise<string> {
  const admin = createAdminClient();
  const { data: movie } = await admin.from("movies").select("id, title, poster_url, backdrop_url, tmdb_id").eq("id", movieId).maybeSingle();
  if (!movie) throw new Error("Movie not found.");
  const { cast } = await getCredits(movie.tmdb_id ?? null, 20);
  const valid = swaps
    .slice(0, 8)
    .map((s) => {
      const orig = cast.find((c) => c.name === s.from?.name);
      const toName = clean(s.to?.name, 80);
      if (!orig || !toName || !Number.isInteger(s.to?.tmdb_id) || toName === orig.name) return null;
      return {
        character: orig.character || null,
        from: { name: orig.name, photo: orig.photoUrl },
        to: { name: toName, photo: typeof s.to.photo === "string" && s.to.photo.startsWith("https://image.tmdb.org/") ? s.to.photo : null, tmdb_id: s.to.tmdb_id },
      } satisfies RecastSwap;
    })
    .filter((x): x is RecastSwap => !!x);
  if (!valid.length) throw new Error("Swap at least one actor.");
  const data: RecastData = { movie_id: movie.id, movie_title: movie.title, poster_url: movie.poster_url, backdrop_url: movie.backdrop_url, swaps: valid };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as unknown as { from: (t: string) => any };
  const { data: row, error } = await db
    .from("lobby_posts")
    .insert({
      user_id: userId,
      game: "recast",
      round_key: `${movie.id}:${randomUUID().slice(0, 8)}`,
      headline: `Recast ${movie.title}`.slice(0, 200),
      caption: clean(caption, 500) || null,
      data,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  friendPosted(userId, row.id as string, `recast ${movie.title}`);
  return row.id as string;
}

/** Set or clear the caption on your own post (a rating's review, or a Lobby post's caption). */
export async function setCaption(userId: string, kind: "rating" | "post", id: string, text: string): Promise<void> {
  const admin = createAdminClient();
  const value = clean(text, 500) || null;
  if (kind === "rating") {
    const { error } = await admin.from("ratings").update({ review: value, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as unknown as { from: (t: string) => any }).from("lobby_posts").update({ caption: value }).eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
}
