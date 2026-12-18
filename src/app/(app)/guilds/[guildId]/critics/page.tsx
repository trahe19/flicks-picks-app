import { redirect } from "next/navigation";

// Members and rosters live together on the League tab.
export default async function GuildCriticsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  redirect(`/guilds/${guildId}/roster`);
}
