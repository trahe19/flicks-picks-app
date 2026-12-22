import type { Metadata } from "next";
import Link from "next/link";
import { Sprout, TrendingUp } from "lucide-react";
import { getIndieSpotlight, type IndieMovie } from "@/services/indie.service";
import { getNews } from "@/services/news.service";

export const metadata: Metadata = {
  title: "Indie Spotlight",
  description: "Small movies, new directors and the breakout hits that beat the blockbusters.",
};
export const revalidate = 3600;

const money = (usd: number | null) =>
  usd ? (usd >= 1e9 ? `$${(usd / 1e9).toFixed(1)}B` : usd < 1e6 ? `$${Math.round(usd / 1e3)}K` : `$${Math.round(usd / 1e6)}M`) : null;
const day = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "TBA";

/** Small movies and the people making them. In FlicksPicks, cheap hits are the sleepers. */
export default async function IndiePage() {
  const [{ upcoming, breakouts, directors }, news] = await Promise.all([getIndieSpotlight(), getNews()]);
  const indieNews = news.items.filter((n) => n.category === "Indie").slice(0, 6);

  return (
    <main className="mx-auto max-w-6xl space-y-14 px-4 pb-20 pt-10 sm:px-6">
      <header className="grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-end">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-300">
            <Sprout className="size-4" /> Indie Spotlight
          </p>
          <h1 className="mt-2 text-5xl font-semibold leading-tight">Root for the little guys</h1>
          <p className="mt-3 max-w-xl text-lg text-muted-foreground">
            Not every great movie has a $200M budget. Here are this season&apos;s smaller releases, the breakouts that beat
            the blockbusters, and the directors to watch.
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-500/10 p-5 ring-1 ring-emerald-400/30">
          <p className="flex items-center gap-2 font-semibold"><TrendingUp className="size-4 text-emerald-300" /> Why they matter in fantasy</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Profit points are based on how many times a movie earns its budget back, up to 8 times over. A $10M movie
            that makes $80M maxes out profit. A $250M movie has to make $2B to do the same.
          </p>
        </div>
      </header>

      <Section title="Coming soon from the little guys" subtitle="Upcoming movies under $40M or from independent studios like A24, Neon and Searchlight. Draft sleepers live here.">
        {upcoming.length ? <Grid movies={upcoming} mode="upcoming" /> : <Empty />}
      </Section>

      <Section title="Breakout hits" subtitle="Small budgets that earned many times over, and what they'd score in FlicksPicks.">
        {breakouts.length ? <Grid movies={breakouts} mode="breakout" /> : <Empty />}
      </Section>

      {directors.length > 0 && (
        <Section title="Directors to watch" subtitle="The people behind this season's smaller movies.">
          <ul className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-6">
            {directors.map((d) => (
              <li key={d.personId}>
                <Link href={`/talent/${d.personId}`} className="group block text-center">
                  <div className="mx-auto aspect-square w-full overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-emerald-400">
                    {d.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.photoUrl} alt={d.name} loading="lazy" className="size-full object-cover" />
                    ) : (
                      <span className="flex size-full items-center justify-center text-lg font-semibold text-muted-foreground">
                        {d.name.split(" ").map((w) => w[0]).join("").slice(0, 2)}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-medium group-hover:underline">{d.name}</p>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{d.movieTitle}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {indieNews.length > 0 && (
        <Section title="Indie news" subtitle="Festivals, first features and small studios.">
          <ul className="divide-y divide-white/8">
            {indieNews.map((n) => (
              <li key={n.id} className="py-4">
                <a href={n.url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">{n.title}</a>
                <p className="mt-1 text-xs text-muted-foreground">{n.source}</p>
              </li>
            ))}
          </ul>
          <Link href="/news" className="mt-4 inline-block text-sm text-emerald-300 hover:underline">More in News → Indie</Link>
        </Section>
      )}
    </main>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

function Empty() {
  return <p className="text-sm text-muted-foreground">Nothing here yet. Check back as the season&apos;s catalog fills in.</p>;
}

function Grid({ movies, mode }: { movies: IndieMovie[]; mode: "upcoming" | "breakout" }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {movies.map((m) => (
        <Wrap key={m.id} href={m.href}>
          <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-emerald-400">
            {m.posterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.posterUrl} alt={m.title} loading="lazy" decoding="async" className="size-full object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center bg-linear-to-br from-emerald-900/40 to-stone-900 p-3 text-center text-xs font-semibold text-white/70">
                {m.title}
              </div>
            )}
            {mode === "breakout" && m.multiple && (
              <span className="absolute left-1.5 top-1.5 rounded-md bg-emerald-500 px-1.5 py-0.5 text-[11px] font-bold text-black">
                {m.multiple.toLocaleString()}× budget
              </span>
            )}
          </div>
          <p className="mt-1.5 line-clamp-1 text-sm font-semibold">{m.title}</p>
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {mode === "upcoming"
              ? [day(m.releaseDate), m.budgetUsd ? `${money(m.budgetUsd)} budget` : m.studio].filter(Boolean).join(" · ")
              : `${money(m.budgetUsd)} → ${money(m.grossUsd)}${m.profitPts !== null ? ` · +${m.profitPts} profit pts` : ""}`}
          </p>
        </Wrap>
      ))}
    </div>
  );
}

function Wrap({ href, children }: { href: string | null; children: React.ReactNode }) {
  return href ? <Link href={href} className="group">{children}</Link> : <div className="group">{children}</div>;
}
