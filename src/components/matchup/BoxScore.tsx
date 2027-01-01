import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { MatchupWithScores, MovieScoreBreakdown } from "@/types";
import { ProfileLink } from "@/components/profile/ProfileLink";

function money(n: number | null | undefined) {
  if (!n) return "—";
  return n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : `$${Math.round(n / 1e6)}M`;
}

type Side = { id: string; name: string; manager: string; total: number; rows: MovieScoreBreakdown[] };

/** ESPN-style box score: both lineups side by side with each starter's stat line. */
export async function BoxScore({ matchup, today, asAnticipated = false }: { matchup: MatchupWithScores; today?: string; asAnticipated?: boolean }) {
  const day = today ?? new Date().toISOString().slice(0, 10);
  const sides: Side[] = (["a", "b"] as const).map((k) => {
    const critic = k === "a" ? matchup.critic_a : matchup.critic_b;
    const score = k === "a" ? matchup.score_a : matchup.score_b;
    return {
      id: critic.id,
      name: critic.team_name?.trim() || critic.display_name,
      manager: critic.display_name,
      total: Number(score?.total_score ?? 0),
      rows: Array.isArray(score?.breakdown) ? (score!.breakdown as unknown as MovieScoreBreakdown[]) : [],
    };
  });

  const ids = sides.flatMap((s) => s.rows.filter((r) => r.kind !== "talent").map((r) => r.movie_id));
  const supabase = await createClient();
  const [{ data: movies }, { data: stats }, { data: frozen }] = await Promise.all([
    ids.length ? supabase.from("movies").select("id, poster_url, release_date").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("movie_stats").select("*").in("movie_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("movie_window_stats").select("*").in("movie_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const movie = (id: string) => (movies ?? []).find((m) => m.id === id);
  // Projections for starters that haven't opened yet, so the live score shows where it's headed.
  const unopened = (movies ?? []).filter((m) => !m.release_date || m.release_date > day).map((m) => m.id);
  const { projectMovies } = await import("@/services/projections.service");
  const proj = unopened.length ? await projectMovies(unopened, { asAnticipated }).catch(() => new Map<string, number>()) : new Map<string, number>();
  const projectedTotal = (rows: MovieScoreBreakdown[]) =>
    rows.reduce((n, r) => {
      if (r.kind === "talent") return n + r.total_points;
      return n + (proj.has(r.movie_id) ? proj.get(r.movie_id)! : r.total_points);
    }, 0);
  const stat = (id: string) => (frozen ?? []).find((s) => s.movie_id === id) ?? (stats ?? []).find((s) => s.movie_id === id);
  const winner = matchup.is_final ? matchup.winner_id : null;

  return (
    <div className="grid gap-8 md:grid-cols-2">
      {sides.map((side, i) => {
        const id = i === 0 ? matchup.critic_a_id : matchup.critic_b_id;
        return (
          <div key={id} className={cn("min-w-0 border-t-2 border-white/10 pt-3", winner === id && "border-primary")}>
            <div className="mb-3 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <ProfileLink id={side.id} className="block">
                  <p className="truncate font-semibold">{side.name}</p>
                  {side.name !== side.manager && <p className="truncate text-xs text-muted-foreground">{side.manager}</p>}
                </ProfileLink>
              </div>
              <div className="text-right">
                <p className="text-2xl num tabular-nums">{side.total.toFixed(1)}</p>
                {!matchup.is_final && side.rows.some((r) => proj.has(r.movie_id)) && (
                  <p className="eyebrow text-[11px] text-primary">Proj. {projectedTotal(side.rows).toFixed(1)}</p>
                )}
              </div>
            </div>
            {side.rows.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No starters this month.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {side.rows.map((r) => {
                  if (r.kind === "talent") {
                    return (
                      <li key={r.movie_id} className="py-2.5">
                        <div className="flex items-center gap-3">
                          <MiniPoster src={r.profile_url ?? null} title={r.person_name ?? r.title} className="rounded-full" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{r.person_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {r.talent_role === "director" ? "Director" : r.billing === 0 ? "Lead" : "Co-lead"} · {r.movie_title}
                            </p>
                            {(r.box_office_missing || (r.total_points !== 0 && (r.bonuses?.length || r.profit_pending))) && (
                              <p className="text-xs text-primary">
                                {r.bonuses?.join(" · ")}
                                <PendingNote row={r} />
                              </p>
                            )}
                          </div>
                          <p className="text-right text-sm font-semibold tabular-nums">{r.total_points.toFixed(1)}</p>
                        </div>
                      </li>
                    );
                  }
                  const m = movie(r.movie_id);
                  const opened = !!m?.release_date && m.release_date <= day;
                  const s = opened ? stat(r.movie_id) : undefined;
                  const critic =
                    s && (s.rt_score !== null || s.meta_score !== null)
                      ? Math.round(([s.rt_score, s.meta_score].filter((x) => x !== null) as number[]).reduce((a, b) => a + b, 0) / [s.rt_score, s.meta_score].filter((x) => x !== null).length)
                      : null;
                  return (
                    <li key={r.movie_id} className="py-2.5">
                      <div className="flex items-center gap-3">
                        <MiniPoster src={m?.poster_url ?? null} title={r.title} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{r.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {opened ? (
                              <>
                                {formatRelease(m?.release_date ?? null)} · {money(r.box_office_usd !== undefined ? r.box_office_usd : s?.box_office_usd)}
                                {s?.budget_usd ? ` on ${money(s.budget_usd)}` : ""} · Critics {critic ?? "—"} · IMDb {s?.imdb_rating ?? "—"}
                              </>
                            ) : (
                              <>Opens {formatRelease(m?.release_date ?? null)}</>
                            )}
                          </p>
                          {opened && (r.bonuses?.length || r.profit_pending || r.box_office_missing) && (
                            <p className="text-xs text-primary">
                              {r.bonuses?.join(" · ")}
                              <PendingNote row={r} />
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          {proj.has(r.movie_id) ? (
                            <>
                              <p className="num text-base text-primary/90">{proj.get(r.movie_id)!.toFixed(1)}</p>
                              <p className="eyebrow text-[9px] text-muted-foreground">Proj.</p>
                            </>
                          ) : (
                            <p className="text-sm font-semibold tabular-nums">{r.total_points.toFixed(1)}</p>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** "Box office not reported yet" beats "profit pending": the first means no US number exists yet (score can't go below 0). */
function PendingNote({ row }: { row: MovieScoreBreakdown }) {
  const sep = row.bonuses?.length ? " · " : "";
  if (row.box_office_missing)
    return (
      <span className="text-muted-foreground" title="No US box office has been reported yet. Until it is, this movie keeps its review points but can't score below 0.">
        {sep}box office not reported yet
      </span>
    );
  if (row.profit_pending) return <span className="text-muted-foreground">{sep}profit pending</span>;
  return null;
}
