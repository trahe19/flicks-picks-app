"use server";

import { after } from "next/server";
import { recordPick, autoPickIfExpired, runBotPicks } from "@/services/draft/draft.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { isTalentId } from "@/utils/talent";

async function draftSeason(draftId: string): Promise<number> {
  const { data } = await createAdminClient().from("drafts").select("season_year").eq("id", draftId).single();
  return data?.season_year ?? new Date().getUTCFullYear();
}
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { getMovieDetail } from "@/services/movie-detail.service";
import type { DraftMovieInfo } from "@/types/movie";

export async function pickMovie(
  draftId: string,
  guildId: string,
  movieId: string
): Promise<{ error?: string }> {
  try {
    let userId = MOCK_USER_ID;
    if (!USE_MOCK) {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { error: "You've been signed out. Sign in again to keep drafting (your seat is saved)." };
      userId = user.id;
    }

    await recordPick(draftId, userId, movieId);
    // Answer at once: the room already shows the pick, and the fresh board arrives through the live
    // sync. (Re-rendering the whole page here made every pick wait on it.) Bots answer after.
    void guildId;
    after(async () => runBotPicks(draftId, await draftSeason(draftId)));
    return {};
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to submit pick";
    return { error: msg };
  }
}

/** Called by any critic's browser when the pick clock hits zero. */
export async function autoPickAction(draftId: string, guildId: string): Promise<{ picked: boolean }> {
  if (USE_MOCK) return { picked: false };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { picked: false };
  // Only members of this draft's guild can trigger it (draft is RLS-visible to members only)
  const { data: draft } = await supabase.from("drafts").select("id").eq("id", draftId).maybeSingle();
  if (!draft) return { picked: false };

  const season = await draftSeason(draftId);
  let picked = await autoPickIfExpired(draftId, season);
  if ((await runBotPicks(draftId, season)) > 0) picked = true;
  void guildId; // the open rooms refresh themselves through the live sync
  return { picked };
}

/**
 * Extra scouting info for the draft-room movie card: trailer, cast, director, studio.
 * The card already has the movie row; this adds what lives only on TMDB.
 */
export async function getDraftMovieInfo(movieId: string): Promise<DraftMovieInfo | null> {
  if (isTalentId(movieId)) return null; // actors/directors: the card shows their movies from the pool row
  const detail = await getMovieDetail(movieId);
  if (!detail) return null;
  return {
    trailerUrl: detail.trailerUrl,
    cast: detail.credits.cast.slice(0, 8),
    directors: detail.credits.directors,
    studios: detail.studios,
  };
}
