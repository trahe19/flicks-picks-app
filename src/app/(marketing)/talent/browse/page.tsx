import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TalentFilters } from "@/components/talent/TalentFilters";
import { getTalentIndex } from "@/services/talent-pages.service";
import { careerRankedCount, getTalentStats, searchTalent, TALENT_SORTS, type TalentSort, type TalentStatRow } from "@/services/talent-stats.service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Browse actors & directors" };
export const revalidate = 3600;

const PAGE_SIZE = 48;
const SORTS: Array<{ key: "season" | TalentSort; label: string }> = [{ key: "season", label: "FlicksPoints this season" }, ...TALENT_SORTS];

const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : `$${Math.round(n / 1e6)}M`);
const VALUE: Record<TalentSort, (r: TalentStatRow) => string> = {
  imdb: (r) => `${r.imdb?.toFixed(1)} IMDb`,
  rt: (r) => `${r.rt}% RT`,
  meta: (r) => `${r.meta} Metacritic`,
  boxoffice: (r) => money(r.boxoffice),
  avgbox: (r) => `${money(r.avgbox ?? 0)} a movie`,
  points: (r) => `${r.points?.toFixed(1)} avg pts`,
  movies: (r) => `${r.movies} movies`,
};

const TITLE: Record<TalentSort, string> = {
  imdb: "average IMDb rating",
  rt: "average Rotten Tomatoes score",
  meta: "average Metacritic score",
  boxoffice: "total box office",
  avgbox: "box office per movie",
  points: "average FlicksPoints",
  movies: "most movies",
};

type Card = { id: string; name: string; profile_url: string | null; value: string | null; sub: string | null; negative?: boolean };

type Props = { searchParams: Promise<{ role?: string; sort?: string; q?: string; page?: string }> };

/** Every actor or director, ranked this season or by a career stat; search by name. */
export default async function BrowseTalentPage({ searchParams }: Props) {
  const sp = await searchParams;
  const role = sp.role === "director" ? "director" : "actor";
  const sort = (SORTS.some((s) => s.key === sp.sort) ? sp.sort : "season") as "season" | TalentSort;
  const q = (sp.q ?? "").trim().toLowerCase();
  const page = Math.max(1, Number(sp.page) || 1);

  let cards: Card[];
  let filling = 0;
  if (sort === "season") {
    const idx = await getTalentIndex();
    cards = (role === "director" ? idx.directors : idx.actors).map((p) => ({
      id: p.id,
      name: p.name,
      profile_url: p.profile_url,
      value: p.points ? `${p.points.toFixed(1)} pts` : null,
      sub: p.points ? null : `${p.seasonMovies} movie${p.seasonMovies === 1 ? "" : "s"} coming`,
      negative: p.points < 0,
    }));
  } else {
    const [rows, ranked] = await Promise.all([getTalentStats(role, sort, 1000), careerRankedCount(role)]);
    if (ranked < 1000) filling = ranked;
    cards = rows.map((r) => ({ id: r.id, name: r.name, profile_url: r.profile_url, value: VALUE[sort](r), sub: sort === "movies" ? null : r.rated < r.movies ? `${r.rated} of ${r.movies} movies` : `${r.movies} movies` }));
  }
  // Keep each person's rank in the full list, even when filtered by name.
  let ranked = cards.map((c, i) => ({ ...c, rank: i + 1 as number | null }));
  if (q) {
    ranked = ranked.filter((c) => c.name.toLowerCase().includes(q));
    if (!ranked.length) ranked = (await searchTalent(q)).map((p) => ({ ...p, value: null, sub: null, rank: null }));
  }
  const pages = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const shown = ranked.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const who = role === "director" ? "Directors" : "Actors";
  const title = q ? `${who} matching “${sp.q?.trim()}”` : sort === "season" ? `${who} this season` : `${who} by ${TITLE[sort]}`;
  const href = (p: number) => {
    const next = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as Array<[string, string]>);
    next.set("page", String(p));
    return `/talent/browse?${next}`;
  };

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 pb-16 pt-8">
      <header>
        <Link href="/talent" className="text-sm text-muted-foreground hover:text-foreground">
          ← Actors &amp; Directors
        </Link>
        <h1 className="text-3xl font-black tracking-tight">{title}</h1>
        {sort !== "season" && !q && (
          <p className="mt-1 text-sm text-muted-foreground">
            Whole careers: every notable movie they {role === "director" ? "directed" : "led"}. Box office is US, in today&apos;s dollars.
            {filling > 0 && ` Still filling in: ${filling} ${who.toLowerCase()} ranked so far, the biggest names first, with more every night.`}
          </p>
        )}
      </header>
      <Suspense>
        <TalentFilters sorts={SORTS} />
      </Suspense>
      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{q ? "Nobody by that name yet." : "Careers are still loading. Check back tomorrow."}</p>
      ) : (
        <ol className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 md:grid-cols-6">
          {shown.map((p) => (
            <li key={p.id}>
              <Link href={`/talent/${p.id}`} className="group block">
                <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-primary">
                  {p.profile_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.profile_url} alt="" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <span className="flex size-full items-center justify-center text-lg font-semibold text-muted-foreground">{p.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}</span>
                  )}
                  {p.rank && <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-xs font-bold tabular-nums text-white">#{p.rank}</span>}
                </div>
                <p className="mt-1 line-clamp-1 text-sm font-semibold leading-tight group-hover:text-primary">{p.name}</p>
                {(p.value || p.sub) && (
                  <p className="text-xs tabular-nums">
                    {p.value && <span className={cn("font-semibold", p.negative ? "text-rose-400" : "text-primary")}>{p.value}</span>}
                    {p.value && p.sub && <span className="text-muted-foreground"> · </span>}
                    {p.sub && <span className="text-muted-foreground">{p.sub}</span>}
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ol>
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pages">
          {page > 1 ? (
            <Link href={href(page - 1)} className="rounded-full border px-3 py-1 hover:bg-accent">← Previous</Link>
          ) : (
            <span className="rounded-full border px-3 py-1 opacity-40">← Previous</span>
          )}
          <span className="text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? (
            <Link href={href(page + 1)} className="rounded-full border px-3 py-1 hover:bg-accent">Next →</Link>
          ) : (
            <span className="rounded-full border px-3 py-1 opacity-40">Next →</span>
          )}
        </nav>
      )}
    </main>
  );
}
