import type { Metadata } from "next";
import Link from "next/link";
import { Zap, DollarSign, Users, Newspaper } from "lucide-react";
import { FantasyBlog } from "@/components/dashboard/FantasyBlog";
import { SendButton } from "@/components/dm/SendButton";
import { getNews, type NewsItem } from "@/services/news.service";
import { getUpcomingPosterMovies } from "@/services/movie.service";

export const metadata: Metadata = {
  title: "Fantasy news",
  description: "Projections, start/sit calls and the headlines that move FlicksPoints: release date changes, casting and box office.",
};

export const revalidate = 1800;

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

/**
 * The fantasy desk: our lineup reading (projections, start/sit, columns) and only the headlines that
 * can change a season: stories about movies in the pool, box office, and casting.
 */
export default async function FantasyNewsPage() {
  const [news, upcoming] = await Promise.all([getNews(), getUpcomingPosterMovies(8).catch(() => [])]);
  const impact = news.items.filter((i) => i.movie);
  const boxOffice = news.items.filter((i) => !i.movie && i.category === "Box Office").slice(0, 6);
  const casting = news.items.filter((i) => !i.movie && i.category === "Casting").slice(0, 6);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-primary/80">The fantasy desk</p>
          <h1 className="display-title text-4xl sm:text-5xl">Fantasy news</h1>
          <p className="mt-1 text-sm text-muted-foreground">Everything that can move FlicksPoints, in one place.</p>
        </div>
        <Link href="/news" className="text-sm text-primary hover:underline">
          All movie news →
        </Link>
      </header>

      <FantasyBlog images={upcoming.map((m) => m.backdrop_url ?? m.poster_url).filter((x): x is string => !!x).slice(0, 6)} showLink={false} />

      <Section icon={<Zap className="size-4" />} title="Moves that matter" note="Headlines about movies you can draft or claim: date changes, delays, buzz.">
        {impact.length ? <Stories items={impact} /> : <Empty>No fantasy-relevant headlines right now. Check back soon.</Empty>}
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section icon={<DollarSign className="size-4" />} title="Box office">
          {boxOffice.length ? <Stories items={boxOffice} compact /> : <Empty>No box office stories right now.</Empty>}
        </Section>
        <Section icon={<Users className="size-4" />} title="Casting">
          {casting.length ? <Stories items={casting} compact /> : <Empty>No casting stories right now.</Empty>}
        </Section>
      </div>
    </main>
  );
}

function Section({ icon, title, note, children }: { icon: React.ReactNode; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <span className="text-primary">{icon}</span> {title}
        </h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

function Stories({ items, compact = false }: { items: NewsItem[]; compact?: boolean }) {
  return (
    <ul className={compact ? "scoreboard divide-y divide-white/8 overflow-hidden" : "grid gap-4 sm:grid-cols-2"}>
      {items.map((i) =>
        compact ? (
          <li key={i.id} className="flex items-start gap-3 px-4 py-3">
            <Newspaper className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <a href={i.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline">
                {i.title}
              </a>
              <p className="text-xs text-muted-foreground">
                {i.source} · {when(i.publishedAt)}
              </p>
            </div>
            <SendButton attachment={{ kind: "article", path: i.url, title: i.title, subtitle: i.source, image: i.imageUrl }} />
          </li>
        ) : (
          <li key={i.id} className="ticket overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
            {i.imageUrl && (
              <a href={i.url} target="_blank" rel="noopener noreferrer" className="block aspect-video overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.imageUrl} alt="" className="size-full object-cover" />
              </a>
            )}
            <div className="space-y-2 p-4">
              <p className="text-xs text-muted-foreground">
                {i.source} · {when(i.publishedAt)}
              </p>
              <a href={i.url} target="_blank" rel="noopener noreferrer" className="line-clamp-3 block font-bold leading-snug hover:underline">
                {i.title}
              </a>
              <div className="flex flex-wrap items-center gap-2">
                {i.movie && (
                  <Link href={`/movies/${i.movie.id}`} className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20">
                    <Zap className="size-3" /> {i.movie.title}
                  </Link>
                )}
                <SendButton attachment={{ kind: "article", path: i.url, title: i.title, subtitle: i.source, image: i.imageUrl }} />
              </div>
            </div>
          </li>
        ),
      )}
    </ul>
  );
}
