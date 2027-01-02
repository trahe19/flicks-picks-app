import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProjections } from "@/services/projections.service";
import { isPremium } from "@/services/premium.service";
import { MockDraft, type MockMovie } from "@/components/draft/MockDraft";
import { MockYearSelect } from "@/components/draft/MockYearSelect";
import { releaseMonth } from "@/utils/lineup";
import { seasonMonths } from "@/utils/season";
import { createAdminClient } from "@/lib/supabase/admin";
import { preseasonProjections } from "@/services/preseason.service";
import { SCORING_BILLING_MAX, roleLabel, talentShare, type TalentRole } from "@/utils/talent";

export const metadata: Metadata = { title: "Mock draft" };

const OLDEST = 2000;

/**
 * Practice drafts against bots. Everyone gets last season and the upcoming one;
 * Premium can mock any season back to 2000.
 */
export default async function MockDraftPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const now = new Date();
  const upcoming = now.getUTCMonth() + 1 >= 12 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  const free = [upcoming, upcoming - 1];
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const premium = await isPremium(user?.id);

  const asked = Number((await searchParams).year);
  const wanted = Number.isInteger(asked) && asked >= OLDEST && asked <= upcoming ? asked : upcoming;
  const locked = !premium && !free.includes(wanted);
  const season = locked ? upcoming : wanted;

  const today = now.toISOString().slice(0, 10);
  const start = season === upcoming && today > `${season}-04-01` ? today : `${season}-04-01`;
  const list = await getProjections(start, `${season}-12-31`);
  const pool: MockMovie[] = list
    .map((p): MockMovie => ({ id: p.movie_id, kind: "movie", title: p.title, poster_url: p.poster_url, release_date: p.release_date, points: p.points, month: releaseMonth(p.release_date, season) ?? 0, genres: p.genres }))
    .filter((m) => m.month > 0);
  // Seasons that have started: today's buzz already knows how those movies did, so show honest
  // preseason projections instead and grade on what really scored.
  const hindsight = season < upcoming;
  if (hindsight && pool.length) {
    const { data: stats } = await createAdminClient().from("movie_stats").select("movie_id, budget_usd").in("movie_id", pool.map((m) => m.id));
    const budget = new Map((stats ?? []).map((x) => [x.movie_id, x.budget_usd as number | null]));
    const genres = new Map(list.map((p) => [p.movie_id, p.genres]));
    const pre = await preseasonProjections(
      season,
      pool.map((m) => ({ id: m.id, title: m.title, release_date: m.release_date, genres: genres.get(m.id) ?? [], budget: budget.get(m.id) ?? null }))
    ).catch(() => null);
    if (pre) for (const m of pool) {
      const p = pre.get(m.id);
      if (p) {
        if (Number.isFinite(p.proj)) m.points = p.proj;
        m.actual = p.actual;
      }
    }
  }
  const talent = pool.length >= 30 ? await mockTalent(pool).catch(() => [] as MockMovie[]) : [];
  const months = seasonMonths().map((m) => m.month).filter((m) => pool.some((p) => p.month === m));
  const years = Array.from({ length: upcoming - OLDEST + 1 }, (_, i) => upcoming - i).map((y) => ({ year: y, locked: !premium && !free.includes(y) }));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display-title text-3xl sm:text-4xl">Mock draft · {season}</h1>
          <p className="text-sm text-muted-foreground">
            {hindsight
              ? "Draft with the projections we'd have made before the season, then get graded on what really happened. "
              : "Practice against bots using our projections, then see your grade. "}
            {premium ? "Premium: any season since 2000." : (
              <>
                Free for {upcoming - 1} and {upcoming}.{" "}
                <Link href="/premium" className="text-primary hover:underline">Premium</Link> unlocks every season since 2000.
              </>
            )}
          </p>
        </div>
        <MockYearSelect years={years} year={season} />
      </header>
      {locked && (
        <p className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
          <Lock className="size-4 text-primary" /> Mocking {wanted} is part of <Link href="/premium" className="font-medium text-primary hover:underline">Premium</Link>. Here&apos;s {upcoming} instead.
        </p>
      )}
      {pool.length < 30 ? (
        <p className="text-sm text-muted-foreground">Not enough {season} releases on file yet. Check back soon.</p>
      ) : (
        <MockDraft key={season} pool={[...pool, ...talent]} months={months} storageKey={`mock-draft-v4-${season}`} hindsight={hindsight} season={season} />
      )}
    </div>
  );
}

/**
 * Actors and directors for a mock draft: everyone billed lead/co-lead or directing a pool movie,
 * projected with the same talent shares the real game uses.
 */
async function mockTalent(pool: MockMovie[]): Promise<MockMovie[]> {
  const byId = new Map(pool.map((m) => [m.id, m]));
  const ids = [...byId.keys()];
  const rows: Array<{ movie_id: string; role: TalentRole; billing: number; person_id: string; people: { name: string; profile_url: string | null } | null }> = [];
  const admin = createAdminClient();
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await admin
      .from("movie_credits")
      .select("movie_id, role, billing, person_id, people(name, profile_url)")
      .in("movie_id", ids.slice(i, i + 150))
      .lte("billing", SCORING_BILLING_MAX);
    rows.push(...((data ?? []) as unknown as typeof rows));
  }
  const people = new Map<string, MockMovie & { credits: string[]; movies: NonNullable<MockMovie["talentMovies"]> }>();
  for (const r of rows) {
    const m = byId.get(r.movie_id);
    if (!m || !r.people) continue;
    const key = `${r.role}:${r.person_id}`;
    const cur = people.get(key) ?? { id: key, kind: r.role, title: r.people.name, poster_url: r.people.profile_url, release_date: m.release_date, points: 0, actual: m.actual === undefined ? undefined : 0, month: 0, credits: [], movies: [] };
    cur.points += m.points * talentShare(r.role, r.billing);
    if (cur.actual !== undefined) cur.actual = (cur.actual ?? 0) + (m.actual ?? m.points) * talentShare(r.role, r.billing);
    cur.credits.push(`${m.title} (${roleLabel(r.role, r.billing)})`);
    cur.movies.push({ movie_id: m.id, title: m.title, release_date: m.release_date, billing: r.billing });
    if (m.release_date < cur.release_date) cur.release_date = m.release_date;
    people.set(key, cur);
  }
  const all = [...people.values()].map(({ credits, movies, ...t }) => ({
    ...t,
    talentMovies: movies,
    points: Math.round(t.points * 10) / 10,
    actual: t.actual == null ? t.actual : Math.round(t.actual * 10) / 10,
    note: credits.join(" · "),
  }));
  const top = (role: TalentRole, n: number) => all.filter((t) => t.kind === role).sort((a, b) => b.points - a.points).slice(0, n);
  return [...top("actor", 60), ...top("director", 40)];
}
