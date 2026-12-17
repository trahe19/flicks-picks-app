import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { MiniPoster } from "@/components/gameplay/MiniPoster";
import { getGuildById } from "@/services/guild.service";
import { getPlayoffs, type PlayoffSide } from "@/services/playoff.service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Playoffs" };

interface Props {
  params: Promise<{ guildId: string }>;
}

function fmt(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export default async function PlayoffsPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const view = await getPlayoffs(guildId);
  const semis = view.matchups.filter((m) => m.round === "semifinal");
  const final = view.matchups.find((m) => m.round === "final");
  const champion = final?.is_final ? (final.winner_id === final.a.critic_id ? final.a : final.b) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Playoffs"
        description={`Awards season. The top 4 after December make it. Globes & Noms semifinal (Oscar nominations ${fmt(view.dates.nominations)}), then Oscar Night (${fmt(view.dates.oscars)}).`}
      />

      {champion && (
        <div className="flex items-center gap-3 rounded-xl border border-primary/50 bg-primary/10 p-4">
          <Trophy className="size-6 text-primary" />
          <p className="font-semibold">{champion.name} is the {guild.season_year} champion!</p>
        </div>
      )}

      {view.matchups.length === 0 ? (
        <section className="rounded-xl border p-4">
          <h3 className="mb-1 font-semibold">Playoff race</h3>
          <p className="mb-3 text-sm text-muted-foreground">
            {view.regularSeasonOver
              ? "The bracket is being set — check back after the nightly update."
              : "The bracket is set once every regular-season month is final (early February). Top 4 make it (top 2 in guilds under 6 critics)."}
          </p>
          <ol className="space-y-1 text-sm">
            {view.standings.map((s, i) => (
              <li key={s.critic_id} className={cn("flex justify-between rounded px-2 py-1", i < 4 && "bg-primary/10")}>
                <span>
                  {i + 1}. {s.name}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {s.wins}–{s.losses} · {s.points.toFixed(1)} pts
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <>
          {final && <Matchup title="🏆 Oscar Night — Final" m={final} kind="final" />}
          {semis.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {semis.map((m) => (
                <Matchup key={m.id} title="Globes & Noms — Semifinal" m={m} kind="semifinal" />
              ))}
            </div>
          )}
        </>
      )}

      <p className="text-xs text-muted-foreground">
        Semifinal: Golden Globe win 3 · Oscar nomination 2. Final: Oscar win 5 · Best Picture +15. Only movies that started in
        their release month count. Ties go to the higher seed.
      </p>
    </div>
  );
}

function Matchup({
  title,
  m,
  kind,
}: {
  title: string;
  m: { is_final: boolean; winner_id: string | null; a: PlayoffSide; b: PlayoffSide };
  kind: "semifinal" | "final";
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="mb-3 font-semibold">
        {title} {m.is_final ? <span className="text-xs font-normal text-muted-foreground">· Final</span> : <span className="text-xs font-normal text-primary">· Live</span>}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {[m.a, m.b].map((s) => (
          <div key={s.critic_id} className={cn("rounded-lg p-3", m.winner_id === s.critic_id ? "bg-primary/10 ring-1 ring-primary/50" : "bg-muted/30")}>
            <div className="mb-2 flex items-baseline justify-between">
              <p className="font-medium">
                <span className="text-xs text-muted-foreground">#{s.seed}</span> {s.name}
              </p>
              <p className="text-lg font-bold tabular-nums">{(s.score ?? 0).toFixed(0)}</p>
            </div>
            <ul className="space-y-1.5">
              {s.movies.slice(0, 6).map((mv) => (
                <li key={mv.id} className="flex items-center gap-2 text-xs">
                  <MiniPoster src={mv.poster_url} title={mv.title} className="h-8 w-6" />
                  <span className="flex-1 truncate">{mv.title}</span>
                  <span className="text-muted-foreground">
                    {kind === "semifinal"
                      ? `${mv.awards?.globe_wins ?? 0} Globes · ${mv.awards?.oscar_nominations ?? 0} noms`
                      : `${mv.awards?.oscar_wins ?? 0} Oscars${mv.awards?.best_picture_win ? " · Best Picture" : ""}`}
                  </span>
                </li>
              ))}
              {s.movies.length === 0 && <li className="text-xs text-muted-foreground">No eligible movies.</li>}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
