import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { getGuildById } from "@/services/guild.service";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Guild history" };

interface Props {
  params: Promise<{ guildId: string }>;
}

interface SeasonRow {
  season: number;
  champion: string | null;
  runnerUp: string[];
  razzie: string | null;
  standings: Array<{ id: string; name: string; wins: number; losses: number }>;
}

/** Every season this guild has played: Flicks Cup champions, Razzies and final records. */
export default async function GuildHistoryPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const admin = createAdminClient();
  const [{ data: matchups }, { data: playoffs }, { data: members }] = await Promise.all([
    admin.from("matchups").select("season_year, critic_a_id, critic_b_id, winner_id, is_final, is_bye").eq("guild_id", guildId),
    admin.from("playoff_matchups").select("season_year, round, is_final, winner_id, critic_a_id, critic_b_id, critic_c_id").eq("guild_id", guildId),
    admin.from("guild_critics").select("critic_id, profiles(display_name)").eq("guild_id", guildId),
  ]);
  const ids = new Set<string>();
  (matchups ?? []).forEach((m) => [m.critic_a_id, m.critic_b_id].forEach((x) => x && ids.add(x)));
  const { data: profiles } = ids.size ? await admin.from("profiles").select("id, display_name").in("id", [...ids]) : { data: [] };
  const name = (id: string | null) =>
    id
      ? profiles?.find((p) => p.id === id)?.display_name ??
        ((members ?? []) as unknown as Array<{ critic_id: string; profiles: { display_name: string } | null }>).find((m) => m.critic_id === id)?.profiles?.display_name ??
        "Former critic"
      : null;

  const seasons = [...new Set((matchups ?? []).map((m) => m.season_year))].sort((a, b) => b - a);
  const rows: SeasonRow[] = seasons.map((season) => {
    const rec = new Map<string, { wins: number; losses: number }>();
    for (const m of (matchups ?? []).filter((x) => x.season_year === season && x.is_final && !x.is_bye && x.winner_id)) {
      for (const id of [m.critic_a_id, m.critic_b_id]) {
        if (!id) continue;
        const r = rec.get(id) ?? { wins: 0, losses: 0 };
        if (id === m.winner_id) r.wins++;
        else r.losses++;
        rec.set(id, r);
      }
    }
    const final = (playoffs ?? []).find((p) => p.season_year === season && p.round === "final" && p.is_final);
    const razzie = (playoffs ?? []).find((p) => p.season_year === season && p.round === "razzie" && p.is_final);
    return {
      season,
      champion: name(final?.winner_id ?? null),
      runnerUp: final ? [final.critic_a_id, final.critic_b_id, final.critic_c_id].filter((x): x is string => !!x && x !== final.winner_id).map((x) => name(x)!) : [],
      razzie: razzie ? name([razzie.critic_a_id, razzie.critic_b_id].find((x) => x && x !== razzie.winner_id) ?? null) : null,
      standings: [...rec.entries()]
        .map(([id, r]) => ({ id, name: name(id)!, ...r }))
        .sort((a, b) => b.wins - a.wins || a.losses - b.losses),
    };
  });

  return (
    <div className="space-y-6">
      <Link href={`/guilds/${guildId}/roster`} className="text-sm text-muted-foreground hover:text-foreground">
        ← All Teams
      </Link>
      <PageHeader title="Guild history" description="Every season: Flicks Cup champions, Razzies and final records." />
      {rows.length === 0 && <p className="text-sm text-muted-foreground">No seasons played yet.</p>}
      {rows.map((r) => (
        <section key={r.season} className="space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold">{r.season}</h3>
            {r.champion ? (
              <p className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                <Trophy className="size-4" /> {r.champion}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Flicks Cup not decided yet</p>
            )}
          </div>
          {(r.runnerUp.length > 0 || r.razzie) && (
            <p className="text-xs text-muted-foreground">
              {r.runnerUp.length > 0 && <>Oscar Night: {r.runnerUp.join(" and ")}. </>}
              {r.razzie && <>🍅 Razzie: {r.razzie}.</>}
            </p>
          )}
          <ol className="grid gap-1 text-sm sm:grid-cols-2">
            {r.standings.map((s, i) => (
              <li key={s.id} className="flex justify-between rounded bg-muted/30 px-2 py-1">
                <Link href={`/u/${s.id}`} className="truncate hover:text-primary">
                  {i + 1}. {s.name}
                </Link>
                <span className="tabular-nums text-muted-foreground">
                  {s.wins}–{s.losses}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
