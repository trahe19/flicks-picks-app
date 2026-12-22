"use server";

import { createClient } from "@/lib/supabase/server";
import { reactToRating, getComments, addComment, deleteComment, type RatingSocial, type RatingComment } from "@/services/social.service";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}

async function viewer(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

export async function reactAction(ratingId: string, value: 1 | -1 | 0): Promise<{ social?: RatingSocial; error?: string }> {
  try {
    if (![1, -1, 0].includes(value)) throw new Error("Bad reaction.");
    return { social: await reactToRating(await me(), ratingId, value) };
  } catch (e) {
    return fail(e, "Couldn't save that.");
  }
}

export async function commentsAction(ratingId: string): Promise<{ comments: RatingComment[] }> {
  return { comments: await getComments(ratingId, await viewer()) };
}

export async function addCommentAction(ratingId: string, body: string): Promise<{ comments?: RatingComment[]; error?: string }> {
  try {
    const id = await me();
    await addComment(id, ratingId, body);
    return { comments: await getComments(ratingId, id) };
  } catch (e) {
    return fail(e, "Couldn't post that.");
  }
}

export async function deleteCommentAction(ratingId: string, commentId: string): Promise<{ comments?: RatingComment[]; error?: string }> {
  try {
    const id = await me();
    await deleteComment(id, commentId);
    return { comments: await getComments(ratingId, id) };
  } catch (e) {
    return fail(e, "Couldn't delete that.");
  }
}
