import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NeonSign } from "@/components/brand/NeonSign";
import { VaultBoard } from "@/components/gameplay/VaultBoard";
import { getGuildWithCritics } from "@/services/guild.service";
import { getVault } from "@/services/vault.service";
import { getTalentVault } from "@/services/talent-vault.service";
import { TalentVault } from "@/components/gameplay/TalentVault";
import { getLineup } from "@/services/lineup.service";
import { createClient } from "@/lib/supabase/server";
import { clockFor } from "@/utils/clock";

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ q?: string; month?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  return { title: `${guild?.name ?? "Guild"} - Vault` };
}

export default async function GuildVaultPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { q, month } = await searchParams;
  const initialMonth = Number(month) >= 1 && Number(month) <= 12 ? Number(month) : undefined;
  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [view, talent, lineup, { data: drafts }] = await Promise.all([
    getVault(guildId, user.id, q),
    getTalentVault(guildId, user.id, q),
    getLineup(guildId, user.id),
    supabase.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1),
  ]);
  // Practice seasons: movie pages open as of the season's date, so results it hasn't reached stay hidden.
  const simClock = clockFor((guild as { sim_date?: string | null }).sim_date ?? null).toISOString().slice(0, 10);
  const simAsOf = simClock < new Date().toISOString().slice(0, 10) ? simClock : undefined;
  const myMovies = [...lineup.months.flatMap((m) => m.entries), ...lineup.undated].map((e) => ({ movie: e.movie, locked: e.locked }));

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <NeonSign>Vault</NeonSign>
        <p className="text-sm text-muted-foreground">Movies nobody owns that open after Wednesday&apos;s settlement. Bid Vault Bucks blind; you only pay if you win.</p>
      </header>
      <VaultBoard guildId={guildId} view={view} myMovies={myMovies} draftDone={drafts?.[0]?.status === "completed"} initialQuery={q} initialMonth={initialMonth} asOf={simAsOf} />
      {drafts?.[0]?.status === "completed" && <div id="talent" className="scroll-mt-24" />}
      {drafts?.[0]?.status === "completed" && <TalentVault guildId={guildId} view={talent} bucksLeft={view.budget - view.spent} />}
    </div>
  );
}
