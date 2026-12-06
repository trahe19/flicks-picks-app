"use server";

import { revalidatePath } from "next/cache";
import { recordPick } from "@/services/draft/draft.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";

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
      if (!user) return { error: "Not authenticated" };
      userId = user.id;
    }

    await recordPick(draftId, userId, movieId);
    revalidatePath(`/guilds/${guildId}/draft`);
    return {};
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to submit pick";
    return { error: msg };
  }
}
