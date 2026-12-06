import { GuildTabs } from "@/components/guild/GuildTabs";

export default async function GuildLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = await params;
  return (
    <>
      <GuildTabs guildId={guildId} />
      {children}
    </>
  );
}
