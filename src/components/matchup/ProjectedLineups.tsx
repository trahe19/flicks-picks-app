import Link from "next/link";
import { Clapperboard, User, Film } from "lucide-react";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { ProfileLink } from "@/components/profile/ProfileLink";
import { getLineup } from "@/services/lineup.service";
import { getTalentLineup } from "@/services/talent.service";
import { projectMovies } from "@/services/projections.service";
import { talentShare, roleLabel } from "@/utils/talent";
import type { MatchupWithScores } from "@/types";

type Row = {
  key: string;
  kind: "movie" | "actor" | "director";
  title: string;
  sub: string;
  image: string | null;
  href?: string;
  proj: number;
};

/**
 * A matchup that hasn't started scoring yet: who each side has starting that month right now, with
 * projected FlicksPoints. Lineups can still change until each movie opens.
 */
type Critic = { id: string; team_name?: string | null; display_name: string };

/** Each team's current starters for a month, with projected FlicksPoints. */
async function buildSides(
  guildId: string,
  critics: Critic[],
  month: number,
  asAnticipated: boolean,
) {
  const sides = await Promise.all(
    critics.map(async (c) => {
      const [lineup, talent] = await Promise.all([
        getLineup(guildId, c.id).catch(() => null),
        getTalentLineup(guildId, c.id).catch(() => null),
      ]);
      const movies =
        lineup?.months
          .find((m) => m.month === month)
          ?.entries.filter((e) => e.starting) ?? [];
      const slots = talent?.months.filter((t) => t.month === month) ?? [];
      return { c, movies, slots, maxStarters: lineup?.maxStarters ?? 2 };
    }),
  );
  const ids = [
    ...new Set(
      sides.flatMap((s) => [
        ...s.movies.map((e) => e.movie.id),
        ...s.slots.flatMap((t) =>
          t.starters.flatMap((p) => p.movies.map((m) => m.movie_id)),
        ),
      ]),
    ),
  ];
  const proj = await projectMovies(ids, { asAnticipated }).catch(
    () => new Map<string, number>(),
  );

  return sides.map((s) => {
    const rows: Row[] = s.movies.map((e) => ({
      key: e.movie.id,
      kind: "movie",
      title: e.movie.title,
      sub: `Opens ${formatRelease(e.movie.release_date)}`,
      image: e.movie.poster_url,
      href: `/movies/${e.movie.id}`,
      proj: proj.get(e.movie.id) ?? 0,
    }));
    for (const t of s.slots) {
      for (const p of t.starters) {
        rows.push({
          key: `${t.role}:${p.person_id}`,
          kind: t.role,
          title: p.name,
          sub: p.movies
            .map((m) => `${m.title} · ${roleLabel(t.role, m.billing)}`)
            .join(" / "),
          image: p.profile_url,
          proj: p.movies.reduce(
            (n, m) =>
              n + (proj.get(m.movie_id) ?? 0) * talentShare(t.role, m.billing),
            0,
          ),
        });
      }
    }
    const open =
      Math.max(0, s.maxStarters - s.movies.length) +
      s.slots.reduce((n, t) => n + Math.max(0, t.slots - t.starters.length), 0);
    return { ...s, rows, open, total: rows.reduce((n, r) => n + r.proj, 0) };
  });
}
type Built = Awaited<ReturnType<typeof buildSides>>[number];
const teamName = (c: Critic) => c.team_name?.trim() || c.display_name;

function StarterList({ b }: { b: Built }) {
  return (
    <div className="scoreboard overflow-hidden">
      <p className="eyebrow border-b border-white/8 px-4 py-2 text-[#ff3347]/80">
        {teamName(b.c)} · starting
      </p>
      <ul className="divide-y divide-white/6">
        {b.rows.map((r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-2.5">
            {r.image ? (
              <MiniPoster
                src={r.image}
                title={r.title}
                className={
                  r.kind === "movie" ? undefined : "size-10 rounded-full"
                }
              />
            ) : (
              <span className="flex size-10 items-center justify-center rounded-full bg-white/8">
                {r.kind === "actor" ? (
                  <User className="size-4" />
                ) : r.kind === "director" ? (
                  <Clapperboard className="size-4" />
                ) : (
                  <Film className="size-4" />
                )}
              </span>
            )}
            <div className="min-w-0 flex-1">
              {r.href ? (
                <Link
                  href={r.href}
                  className="block truncate text-sm font-medium hover:underline"
                >
                  {r.title}
                </Link>
              ) : (
                <p className="truncate text-sm font-medium">{r.title}</p>
              )}
              <p className="truncate text-xs text-muted-foreground">
                {r.kind !== "movie" && (
                  <span className="eyebrow mr-1 text-[10px] text-primary">
                    {r.kind}
                  </span>
                )}
                {r.sub}
              </p>
            </div>
            <span className="num text-lg text-[#f7f3ea]/80">
              {r.proj.toFixed(1)}
            </span>
          </li>
        ))}
        {b.open > 0 && (
          <li className="px-4 py-2.5 text-xs text-muted-foreground">
            {b.open} open spot{b.open === 1 ? "" : "s"} · nothing starting there
            yet
          </li>
        )}
        {!b.rows.length && !b.open && (
          <li className="px-4 py-4 text-center text-sm text-muted-foreground">
            No starters this month.
          </li>
        )}
      </ul>
    </div>
  );
}

/**
 * A bye month that hasn't started: the team's projected starters against the projected Field
 * (the median of every other team's projected total that month).
 */
export async function ProjectedField({
  critic,
  others,
  month,
  guildId,
  asAnticipated,
}: {
  critic: Critic;
  others: Critic[];
  month: number;
  guildId: string;
  asAnticipated: boolean;
}) {
  const [me, ...rest] = await buildSides(
    guildId,
    [critic, ...others],
    month,
    asAnticipated,
  );
  const totals = rest.map((r) => r.total).sort((x, y) => x - y);
  const mid = Math.floor(totals.length / 2);
  const field = !totals.length
    ? 0
    : totals.length % 2
      ? totals[mid]
      : (totals[mid - 1] + totals[mid]) / 2;
  return (
    <div className="space-y-4">
      <div className="scoreboard grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <ProfileLink id={critic.id} className="block">
            <p className="truncate font-semibold">{teamName(critic)}</p>
          </ProfileLink>
          <p className="num text-4xl text-[#f7f3ea]">{me.total.toFixed(1)}</p>
          <p className="eyebrow text-[11px] text-muted-foreground">Projected</p>
        </div>
        <span className="num text-2xl text-primary">VS</span>
        <div className="min-w-0 text-right">
          <p className="truncate font-semibold">The Field</p>
          <p className="num text-4xl text-[#f7f3ea]">{field.toFixed(1)}</p>
          <p className="eyebrow text-[11px] text-muted-foreground">
            Projected median
          </p>
        </div>
      </div>
      <StarterList b={me} />
    </div>
  );
}

/**
 * A matchup that hasn't started scoring yet: who each side has starting that month right now, with
 * projected FlicksPoints. Lineups can still change until each movie opens.
 */
export async function ProjectedLineups({
  matchup,
  asAnticipated,
  guildId,
}: {
  matchup: MatchupWithScores;
  asAnticipated: boolean;
  guildId: string;
}) {
  const built = await buildSides(
    guildId,
    [matchup.critic_a, matchup.critic_b],
    matchup.month,
    asAnticipated,
  );

  return (
    <div className="space-y-4">
      <div className="scoreboard grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-4 sm:px-6">
        {built.map((b, i) => (
          <div
            key={b.c.id}
            className={i === 0 ? "min-w-0" : "order-3 min-w-0 text-right"}
          >
            <ProfileLink id={b.c.id} className="block">
              <p className="truncate font-semibold">{teamName(b.c)}</p>
            </ProfileLink>
            <p className="num text-4xl text-[#f7f3ea]">{b.total.toFixed(1)}</p>
            <p className="eyebrow text-[11px] text-muted-foreground">
              Projected
            </p>
          </div>
        ))}
        <span className="num order-2 text-2xl text-primary">VS</span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {built.map((b) => (
          <StarterList key={b.c.id} b={b} />
        ))}
      </div>
    </div>
  );
}
