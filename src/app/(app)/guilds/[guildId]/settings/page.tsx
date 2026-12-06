import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { getGuildWithCritics } from "@/services/guild.service";

interface Props {
  params: Promise<{ guildId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  return { title: `${guild?.name ?? "Guild"} - Settings` };
}

export default async function GuildSettingsPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);

  if (!guild) notFound();

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage your guild settings"
      />
      <div className="text-center py-12">
        <p className="text-muted-foreground">Guild settings functionality coming soon...</p>
      </div>
    </div>
  );
}