import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";

export interface CrewReview {
  id: string;
  movieId: string;
  movieTitle: string;
  posterUrl: string | null;
  score: number;
  review: string;
  author: string;
  authorAvatar: string | null;
  createdAt: string;
}

/**
 * Movie reviews written on the site by the FlicksPicks crew (admin accounts).
 * Crew ratings also count 3× in the FlicksPicks score (see migration
 * 20261219030000_crew_rating_weight.sql). Server-only: uses the service-role client.
 */
export async function getCrewReviews(limit = 6): Promise<CrewReview[]> {
  if (USE_MOCK_SUPPORTING_DATA || !process.env.SUPABASE_SERVICE_ROLE_KEY) return [];
  try {
    const admin = createAdminClient();
    const { data: crew } = await admin.from("profiles").select("id, display_name, avatar_url").eq("is_admin", true);
    if (!crew?.length) return [];
    const byId = new Map(crew.map((c) => [c.id, c]));

    const { data: rows } = await admin
      .from("ratings")
      .select("id, user_id, movie_id, score, review, created_at")
      .eq("role", "movie")
      .in("user_id", crew.map((c) => c.id))
      .not("review", "is", null)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (!rows?.length) return [];

    const { data: movies } = await admin.from("movies").select("id, title, poster_url").in("id", rows.map((r) => r.movie_id));
    const movie = new Map((movies ?? []).map((m) => [m.id, m]));

    return rows
      .filter((r) => r.review && movie.has(r.movie_id))
      .map((r) => ({
        id: r.id,
        movieId: r.movie_id,
        movieTitle: movie.get(r.movie_id)!.title,
        posterUrl: movie.get(r.movie_id)!.poster_url ?? null,
        score: Number(r.score),
        review: r.review!,
        author: byId.get(r.user_id)?.display_name ?? "FlicksPicks crew",
        authorAvatar: byId.get(r.user_id)?.avatar_url ?? null,
        createdAt: r.created_at,
      }));
  } catch {
    return [];
  }
}
