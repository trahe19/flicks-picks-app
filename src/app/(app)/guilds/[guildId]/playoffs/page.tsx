import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { MiniPoster } from "@/components/gameplay/MiniPoster";
import { getGuildById } from "@/services/guild.service";
import { getPlayoffs, type PlayoffMatchupView } from "@/services/playoff.service";
import { bracketPlan, playoffFormat } from "@/utils/playoffs";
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
  const final = view.matchups.find((m) => m.round === "final");
  const semi = view.matchups.find((m) => m.round === "semifinal");
  const razzie = view.matchups.find((m) => m.round === "razzie");
  const champion = final?.is_final ? final.sides.find((s) => s.critic_id === final.winner_id) : null;
  const razzieLoser = razzie?.is_final ? razzie.sides.find((s) => s.critic_id !== razzie.winner_id) : null;
  const plan = bracketPlan(view.critics, view.razzie);
  const cut = plan?.playoffTeams ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Playoffs"
        description={`The Flicks Cup. Globes round (Oscar nominations ${fmt(view.dates.nominations)}), then Oscar Night (${fmt(view.dates.oscars)}).`}
      />

      {final && !final.is_final && final.waiting === 0 && (
        <Link
          href={`/guilds/${guildId}/awards-night`}
          className="flex items-center justify-between rounded-xl border border-primary/50 bg-primary/10 p-4 font-semibold hover:bg-primary/15"
        >
          Oscar Night, live: scores, every category and league chat <span>→</span>
        </Link>
      )}

      {champion && (
        <div className="flex items-center gap-3 rounded-xl border border-primary/50 bg-primary/10 p-4">
          <Trophy className="size-6 text-primary" />
          <p className="font-semibold">
            {champion.name} wins the {guild.season_year} Flicks Cup!
          </p>
        </div>
      )}

      {view.matchups.length === 0 ? (
        <section className="rounded-xl border p-4">
          <h3 className="mb-1 font-semibold">Playoff race</h3>
          <p className="mb-3 text-sm text-muted-foreground">
            {view.regularSeasonOver
              ? "The bracket is being set. Check back after the nightly update."
              : `The bracket is set once every regular-season month is final (early February). ${playoffFormat(view.critics)}.`}
          </p>
          <ol className="space-y-1 text-sm">
            {view.standings.map((s, i) => (
              <li
                key={s.critic_id}
                className={cn(
                  "flex justify-between rounded px-2 py-1",
                  i < cut && "bg-primary/10",
                  plan?.razzie && i + 1 >= plan.razzie[0] && "bg-destructive/10"
                )}
              >
                <span>
                  {i + 1}. {s.name}
                  {plan && i < cut && (plan.finalSeeds.includes(i + 1) && plan.semifinal ? <span className="ml-1 text-xs text-primary">bye</span> : null)}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {s.wins}–{s.losses}
                </span>
              </li>
            ))}
          </ol>
          {plan?.razzie && <p className="mt-2 text-xs text-muted-foreground">Red: playing for the Razzie.</p>}
        </section>
      ) : (
        <>
          {final && <Matchup title="🏆 Oscar Night: the Flicks Cup final" m={final} waitingLabel="Globes round winner" />}
          {semi && <Matchup title="Globes round" m={semi} />}
          {razzie && (
            <>
              {razzieLoser && <p className="text-sm text-muted-foreground">🍅 {razzieLoser.name} takes home the {guild.season_year} Razzie.</p>}
              <Matchup title="🍅 The Razzie (loser takes it home)" m={razzie} />
            </>
          )}
        </>
      )}

      <p className="text-xs text-muted-foreground">
        Movies that started in their release month score for their owner. Your actors and directors score too, and an acting or directing award also
        gives the movie&apos;s owner a share. Ties go to the higher seed.
      </p>
    </div>
  );
}

function Matchup({ title, m, waitingLabel }: { title: string; m: PlayoffMatchupView; waitingLabel?: string }) {
  const cols = m.sides.length + m.waiting >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";
  return (
    <section className="rounded-xl border p-4">
      <h3 className="mb-3 font-semibold">
        {title}{" "}
        {m.is_final ? (
          <span className="text-xs font-normal text-muted-foreground">· Final</span>
        ) : m.waiting ? (
          <span className="text-xs font-normal text-muted-foreground">· Waiting</span>
        ) : (
          <span className="text-xs font-normal text-primary">· Live</span>
        )}
      </h3>
      <div className={cn("grid gap-4", cols)}>
        {m.sides.map((s) => (
          <div key={s.critic_id} className={cn("rounded-lg p-3", m.winner_id === s.critic_id ? "bg-primary/10 ring-1 ring-primary/50" : "bg-muted/30")}>
            <div className="mb-2 flex items-baseline justify-between">
              <p className="font-medium">
                <span className="text-xs text-muted-foreground">#{s.seed}</span> {s.name}
              </p>
              <p className="text-lg font-bold tabular-nums">{(s.score ?? 0).toFixed(0)}</p>
            </div>
            <ul className="space-y-1.5">
              {s.lines.slice(0, 6).map((l) => (
                <li key={l.key} className="flex items-start gap-2 text-xs">
                  <MiniPoster src={l.image} title={l.title} className="h-8 w-6 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{l.title}</span>
                    <span className="block truncate text-muted-foreground">{l.notes.join(" · ")}</span>
                  </span>
                </li>
              ))}
              {s.lines.length === 0 && <li className="text-xs text-muted-foreground">Nothing scored yet.</li>}
            </ul>
          </div>
        ))}
        {Array.from({ length: m.waiting }).map((_, i) => (
          <div key={i} className="grid place-items-center rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
            {waitingLabel ?? "TBD"}
          </div>
        ))}
      </div>
    </section>
  );
}
