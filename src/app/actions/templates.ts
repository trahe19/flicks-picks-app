"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { shareList } from "@/services/list-posts.service";
import type { ListPostData } from "@/utils/templates";

/** Post a tier list / top 10 / etc. to the Lobby (and so your profile). */
export async function shareListAction(input: ListPostData, caption: string): Promise<{ id?: string; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to post." };
  try {
    const id = await shareList(user.id, input, caption);
    revalidatePath("/lobby");
    revalidatePath(`/u/${user.id}`);
    return { id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't post that." };
  }
}
