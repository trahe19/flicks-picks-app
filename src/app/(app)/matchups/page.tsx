import { redirect } from "next/navigation";
import { getGuildsForCritic } from "@/services/guild.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";

// Convenience redirect: /matchups → first guild's matchup page
export default async function MatchupsRedirectPage() {
  let userId = MOCK_USER_ID;
  if (!USE_MOCK) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  const guilds = await getGuildsForCritic(userId);
  if (guilds.length > 0) {
    redirect(`/guilds/${guilds[0].id}/matchups`);
  }
  redirect("/guilds");
}
