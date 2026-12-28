import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMessages } from "@/services/chat.service";
import { GuildChat } from "@/components/guild/AwardsNightLive";

export const metadata = { title: "Guild chat" };

/** The guild's group chat: trash talk, plus trades, Vault wins and weekly recaps as they happen. */
export default async function GuildChatPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const messages = await getMessages(guildId, user.id).catch(() => null);
  if (!messages) redirect(`/guilds/${guildId}`);
  return <GuildChat guildId={guildId} me={user.id} initial={messages} tall />;
}
