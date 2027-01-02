import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NeonSign } from "@/components/brand/NeonSign";
import { VaultBoard } from "@/components/gameplay/VaultBoard";
import { getGuildWithCritics } from "@/services/guild.service";
import { getVault } from "@/services/vault.service";
import { getTalentVault } from "@/services/talent-vault.service";
import { projectMovies } from "@/services/projections.service";
import { talentShare } from "@/utils/talent";
import { getLineup } from "@/services/lineup.service";
import { createClient } from "@/lib/supabase/server";
import { clockFor } from "@/utils/clock";

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ q?: string; month?: string; kind?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  return { title: `${guild?.name ?? "Guild"} - Vault` };
}

export default async function GuildVaultPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { q, month, kind } = await searchParams;
  const initialKind = kind === "actor" || kind === "director" || kind === "movie" ? kind : undefined;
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
  // Projected FlicksPoints for every movie listed, and for talent from their movies still to open.
  // A practice season projects from what was anticipated back then, not how movies turned out.
  const asAnticipated = (guild as { is_simulation?: boolean }).is_simulation === true || !!simAsOf;
  const ids = [...new Set([...view.movies, ...view.futures].map((m) => m.movie.id).concat(talent.people.flatMap((p) => p.credits.map((c) => c.movie_id))))];
  const projMap = await projectMovies(ids, { asAnticipated }).catch(() => new Map<string, number>());
  const projections = Object.fromEntries([...projMap].map(([k, v]) => [k, Math.round(v * 10) / 10]));
  const talentProj = Object.fromEntries(
    talent.people.map((p) => [`${p.role}:${p.person_id}`, Math.round(p.credits.reduce((n, c) => n + (projMap.get(c.movie_id) ?? 0) * talentShare(p.role, c.billing), 0) * 10) / 10]),
  );
  const myMovies = [...lineup.months.flatMap((m) => m.entries), ...lineup.undated].map((e) => ({ movie: e.movie, locked: e.locked }));

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <NeonSign>Vault</NeonSign>
        <p className="text-sm text-muted-foreground">Movies, actors and directors nobody owns, with a movie opening after Wednesday&apos;s settlement. Bid Vault Bucks blind; you only pay if you win.</p>
      </header>
      <VaultBoard
        guildId={guildId}
        view={view}
        talent={talent}
        projections={projections}
        talentProj={talentProj}
        myMovies={myMovies}
        draftDone={drafts?.[0]?.status === "completed"}
        initialQuery={q}
        initialMonth={initialMonth}
        initialKind={initialKind}
        asOf={simAsOf}
      />
    </div>
  );
}
