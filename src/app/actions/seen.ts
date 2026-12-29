"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSeenSuggestions, type SeenSuggestion } from "@/services/taste.service";
import { setWatched } from "@/services/library.service";
import { saveRating } from "@/services/ratings.service";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}

/** Next batch of "you've probably seen these", skipping what they passed on this session. */
export async function seenSuggestionsAction(exclude: string[]): Promise<{ items: SeenSuggestion[]; error?: string }> {
  try {
    const ids = exclude.filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 2000);
    return { items: await getSeenSuggestions(await me(), ids) };
  } catch (e) {
    return { items: [], error: e instanceof Error ? e.message : "Couldn't load movies." };
  }
}

// One tap = how it felt. Keeps quick logging fast; exact scores are still on the movie page.
const FEELING_SCORE = { loved: 9, liked: 7.5, ok: 6, disliked: 3.5 } as const;
export type Feeling = keyof typeof FEELING_SCORE;

/** Mark a movie seen, optionally with a one-tap feeling. Not posted to the Lobby. */
export async function quickLogAction(input: { movieId: string; feeling?: Feeling | null; unseen?: boolean }): Promise<{ error?: string }> {
  try {
    const userId = await me();
    if (!/^[0-9a-f-]{36}$/.test(input.movieId)) throw new Error("Unknown movie.");
    if (input.unseen) {
      await setWatched(userId, input.movieId, false);
    } else {
      await setWatched(userId, input.movieId, true);
      if (input.feeling && input.feeling in FEELING_SCORE) {
        await saveRating(userId, { movieId: input.movieId, role: "movie", score: FEELING_SCORE[input.feeling], watchedEarlier: true });
      }
    }
    revalidatePath("/top");
    revalidatePath(`/u/${userId}`);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save that." };
  }
}
