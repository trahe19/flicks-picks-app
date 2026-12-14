"use server";

import { revalidatePath } from "next/cache";
import { recordPick, autoPickIfExpired, runBotPicks } from "@/services/draft/draft.service";
import { currentSeasonYear } from "@/utils/season";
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
    await runBotPicks(draftId, currentSeasonYear()); // bots answer instantly
    revalidatePath(`/guilds/${guildId}/draft`);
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

  let picked = await autoPickIfExpired(draftId, currentSeasonYear());
  if ((await runBotPicks(draftId, currentSeasonYear())) > 0) picked = true;
  if (picked) revalidatePath(`/guilds/${guildId}/draft`);
  return { picked };
}
