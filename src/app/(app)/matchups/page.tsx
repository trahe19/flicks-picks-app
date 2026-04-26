import { redirect } from "next/navigation";
import { getGuildsForCritic } from "@/services/guild.service";
import { createClient } from "@/lib/supabase/server";

// Convenience redirect: /matchups → first guild's matchup page

export default async function MatchupsRedirectPage() {
  const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

  let userId = "mock-user-1";
  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? "mock-user-1";
  }

  const guilds = await getGuildsForCritic(userId);
  if (guilds.length > 0) {
    redirect(`/guilds/${guilds[0].id}/matchups`);
  }
  redirect("/guilds");
}
