"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Delete one of your own posts. A rating post comes off the Lobby and your Posts (the rating itself
 * stays in your rankings); a clip, Studio edit, recast or Arcade post is deleted.
 */
export async function deletePostAction(kind: "rating" | "post", id: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in first." };
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "Post not found." };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createAdminClient() as unknown as { from: (t: string) => any };
  const { data, error } =
    kind === "rating"
      ? await admin.from("ratings").update({ in_feed: false }).eq("id", id).eq("user_id", user.id).select("id")
      : await admin.from("lobby_posts").delete().eq("id", id).eq("user_id", user.id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can only delete your own posts." };
  revalidatePath("/lobby");
  revalidatePath(`/u/${user.id}`);
  revalidatePath(`/r/${id}`);
  return {};
}
