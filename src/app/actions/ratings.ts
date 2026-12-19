"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { saveRating, removeRating, setFollow } from "@/services/ratings.service";
import type { RatingRole } from "@/types/database";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to rate movies.");
  return user.id;
}

const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

export async function rateAction(input: {
  movieId: string;
  role: RatingRole;
  personId?: string | null;
  score: number;
  review?: string | null;
}): Promise<{ error?: string }> {
  try {
    const userId = await me();
    await saveRating(userId, input);
    revalidatePath(`/movies/${input.movieId}`);
    revalidatePath(`/u/${userId}`);
    return {};
  } catch (e) {
    return fail(e, "Couldn't save your rating.");
  }
}

export async function removeRatingAction(movieId: string, role: RatingRole, personId?: string | null): Promise<{ error?: string }> {
  try {
    const userId = await me();
    await removeRating(userId, movieId, role, personId);
    revalidatePath(`/movies/${movieId}`);
    revalidatePath(`/u/${userId}`);
    return {};
  } catch (e) {
    return fail(e, "Couldn't remove your rating.");
  }
}

export async function followAction(userId: string, follow: boolean): Promise<{ error?: string }> {
  try {
    await setFollow(await me(), userId, follow);
    revalidatePath(`/u/${userId}`);
    revalidatePath("/people");
    return {};
  } catch (e) {
    return fail(e, "Couldn't update.");
  }
}
