import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { VaultBoard } from "@/components/gameplay/VaultBoard";
import { getGuildWithCritics } from "@/services/guild.service";
import { getVault } from "@/services/vault.service";
import { getLineup } from "@/services/lineup.service";
import { createClient } from "@/lib/supabase/server";

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ q?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  return { title: `${guild?.name ?? "Guild"} - Vault` };
}

export default async function GuildVaultPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { q } = await searchParams;
  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [view, lineup, { data: drafts }] = await Promise.all([
    getVault(guildId, user.id, q),
    getLineup(guildId, user.id),
    supabase.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1),
  ]);
  const myMovies = [...lineup.months.flatMap((m) => m.entries), ...lineup.undated].map((e) => ({ movie: e.movie, locked: e.locked }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vault"
        description="Pick up movies nobody owns. Dropped movies sit on waivers until the weekly run, then anyone can grab them."
      />
      <VaultBoard guildId={guildId} view={view} myMovies={myMovies} draftDone={drafts?.[0]?.status === "completed"} initialQuery={q} />
    </div>
  );
}
