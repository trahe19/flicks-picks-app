"use client";

import { useMemo, useState } from "react";
import { SendButton } from "@/components/dm/SendButton";
import Link from "next/link";
import { Zap, PenLine, Star, ArrowUpRight, Gamepad2, Trophy, Clapperboard, Users, DollarSign, Building2, Film, Sprout } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_STYLE, timeAgo } from "./NewsCard";
import type { NewsCategory, NewsItem } from "@/services/news.service";
import type { EditorialPost } from "@/content/editorial";
import type { CrewReview } from "@/services/crew-reviews.service";

type Filter = "All" | "Crew" | "Fantasy impact" | NewsCategory;
const FILTERS: Filter[] = ["All", "Crew", "Indie", "Fantasy impact", "Box Office", "Awards", "Trailers", "Casting", "Reviews", "Industry"];
const PAGE = 12;

/** Colorful fallback art when a story has no image. */
const CATEGORY_ART: Record<NewsCategory, { icon: typeof Film; bg: string }> = {
  Indie: { icon: Sprout, bg: "from-emerald-900/50 to-stone-900" },
  "Box Office": { icon: DollarSign, bg: "from-amber-700/40 to-stone-900" },
  Awards: { icon: Trophy, bg: "from-rose-900/50 to-stone-900" },
  Trailers: { icon: Clapperboard, bg: "from-slate-700/50 to-stone-900" },
  Casting: { icon: Users, bg: "from-stone-600/40 to-stone-900" },
  Reviews: { icon: Star, bg: "from-red-900/40 to-stone-900" },
  Industry: { icon: Building2, bg: "from-zinc-700/40 to-stone-900" },
};

/**
 * Magazine-style news: a big lead story with our crew picks beside it, then a
 * feed of image cards with a sticky sidebar (movies in the headlines + Arcade promo).
 */
export function NewsFeed({
  items,
  posts,
  reviews,
  trailers,
}: {
  items: NewsItem[];
  posts: EditorialPost[];
  reviews: CrewReview[];
  trailers: React.ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>("All");
  const [shown, setShown] = useState(PAGE);

  const stories = useMemo(() => {
    if (filter === "All" || filter === "Crew") return items;
    if (filter === "Fantasy impact") return items.filter((i) => i.movie);
    return items.filter((i) => i.category === filter);
  }, [items, filter]);

  const inHeadlines = useMemo(() => {
    const seen = new Map<string, NonNullable<NewsItem["movie"]> & { count: number }>();
    for (const i of items) {
      if (!i.movie) continue;
      const cur = seen.get(i.movie.id);
      seen.set(i.movie.id, { ...i.movie, count: (cur?.count ?? 0) + 1 });
    }
    return [...seen.values()].sort((a, b) => b.count - a.count).slice(0, 6);
  }, [items]);

  // Only show a tab when it has enough stories to be worth a tap; thin categories stay under "All".
  const visibleFilters = FILTERS.filter((f) => {
    if (f === "All") return true;
    if (f === "Crew") return posts.length + reviews.length > 0;
    if (f === "Fantasy impact") return items.filter((i) => i.movie).length >= 2;
    if (f === "Indie") return true; // always visible: we spotlight small movies on purpose
    return items.filter((i) => i.category === f).length >= 4;
  });

  const lead = filter === "All" ? (items.find((i) => i.imageUrl) ?? items[0]) : null;
  const feed = stories.filter((s) => s !== lead);
  const crewCount = posts.length + reviews.length;

  return (
    <div className="space-y-10">
      {/* ── Lead + From the crew ─────────────────────────────────────────── */}
      {filter === "All" && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
          {lead && <LeadStory item={lead} />}
          <div className="flex min-w-0 flex-col gap-3">
            <p className="eyebrow flex items-center gap-2 text-primary">
              <PenLine className="size-4" /> From the crew
            </p>
            {posts.slice(0, 2).map((p) => (
              <CrewCard key={p.slug} href={`/news/${p.slug}`} kind={p.kind} title={p.title} dek={p.dek} who={p.author} score={p.score} />
            ))}
            {reviews.slice(0, 2).map((r) => (
              <CrewCard key={r.id} href={`/movies/${r.movieId}`} kind="Review" title={r.movieTitle} dek={`“${r.review}”`} who={r.author} score={r.score} poster={r.posterUrl} />
            ))}
            {crewCount > 4 && (
              <button onClick={() => setFilter("Crew")} className="text-left text-sm text-primary hover:underline">
                All crew picks →
              </button>
            )}
          </div>
        </section>
      )}

      {filter === "All" && <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">{trailers}</div>}

      {/* ── Tabs ─────────────────────────────────────────────────────────── */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-4 overflow-x-auto border-y border-white/10 bg-background px-4  sm:-mx-6 sm:px-6">
        <div className="flex gap-2 py-2.5">
          {visibleFilters.map((f) => (
            <button
              key={f}
              onClick={() => {
                setFilter(f);
                setShown(PAGE);
              }}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition",
                filter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
              )}
            >
              {f === "Crew" ? "From the crew" : f === "Indie" ? "Indie & small movies" : f}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_320px]">
        {/* ── Feed ───────────────────────────────────────────────────────── */}
        <div className="min-w-0">
          {filter === "Crew" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {posts.map((p) => (
                <CrewCard key={p.slug} href={`/news/${p.slug}`} kind={p.kind} title={p.title} dek={p.dek} who={p.author} score={p.score} />
              ))}
              {reviews.map((r) => (
                <CrewCard key={r.id} href={`/movies/${r.movieId}`} kind="Review" title={r.movieTitle} dek={`“${r.review}”`} who={r.author} score={r.score} poster={r.posterUrl} />
              ))}
              {crewCount === 0 && <p className="text-sm text-muted-foreground">Crew reviews show up here once we write them.</p>}
            </div>
          ) : (
            <>
              {filter === "Indie" && (
                <Link href="/indie" className="mb-6 flex items-center gap-3 rounded-2xl bg-emerald-500/10 p-4 ring-1 ring-emerald-400/30 hover:ring-emerald-400/60">
                  <Sprout className="size-5 text-emerald-300" />
                  <span className="flex-1 text-sm"><span className="font-semibold">Indie Spotlight:</span> small movies this season, breakout hits and the directors behind them.</span>
                  <ArrowUpRight className="size-4" />
                </Link>
              )}
              <div className="grid gap-6 sm:grid-cols-2">
                {feed.slice(0, 2).map((item) => <BigCard key={item.id} item={item} />)}
              </div>
              <div className="mt-4">
                {feed.slice(2, shown).map((item) => (
                  <div key={item.id}>
                    <Row item={item} />
                  </div>
                ))}
              </div>
              {feed.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No stories here right now.</p>}
              {shown < feed.length && (
                <button onClick={() => setShown((s) => s + PAGE)} className="mx-auto mt-8 block rounded-full border border-white/15 px-6 py-2.5 text-sm font-medium hover:border-primary/60">
                  Load more stories
                </button>
              )}
            </>
          )}
        </div>

        {/* ── Sidebar ────────────────────────────────────────────────────── */}
        <aside className="space-y-6 lg:sticky lg:top-32 lg:h-fit">
          <div className="rounded-2xl bg-primary p-5 text-primary-foreground">
            <Gamepad2 className="size-6" />
            <p className="mt-3 font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">Draft these movies with your friends</p>
            <p className="mt-1 text-sm opacity-80">Start a free guild. Every release date becomes a game day.</p>
            <Link href="/guilds/new" className="mt-4 inline-flex items-center gap-1 rounded-full bg-primary-foreground px-4 py-2 text-sm font-semibold text-primary hover:opacity-90">
              Start a guild <ArrowUpRight className="size-4" />
            </Link>
            <Link href="/arcade/goat" className="mt-3 block text-xs font-medium underline-offset-2 opacity-75 hover:underline">or play today&apos;s GOAT Draft</Link>
          </div>

          {inHeadlines.length > 0 && (
            <div className="rounded-2xl border border-white/10 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Zap className="size-3.5" /> Draft movies in the headlines
              </p>
              <div className="grid grid-cols-3 gap-2">
                {inHeadlines.map((m) => (
                  <Link key={m.id} href={`/movies/${m.id}`} className="group">
                    <div className="aspect-[2/3] overflow-hidden rounded-md bg-white/5">
                      {m.posterUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.posterUrl} alt={m.title} className="size-full object-cover transition group-hover:scale-105" />
                      )}
                    </div>
                    <p className="mt-1 line-clamp-1 text-[11px] font-medium">{m.title}</p>
                    <p className="text-[10px] text-muted-foreground">{m.count} {m.count === 1 ? "story" : "stories"}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 p-4">
            <p className="mb-3 text-sm font-semibold">Quick hits</p>
            <ol className="space-y-3">
              {items.slice(0, 6).map((i, n) => (
                <li key={i.id} className="flex gap-3">
                  <span className="text-2xl font-black leading-none text-white/15">{n + 1}</span>
                  <a href={i.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-sm font-medium leading-snug hover:underline">{i.title}</a>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Art({ item, className }: { item: NewsItem; className?: string }) {
  const art = CATEGORY_ART[item.category];
  const Icon = art.icon;
  return item.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className={cn("size-full object-cover transition duration-500 group-hover:scale-105", className)} />
  ) : (
    <div className={cn("flex size-full items-center justify-center bg-linear-to-br", art.bg, className)}>
      <Icon className="size-10 text-white/40" />
    </div>
  );
}

function Meta({ item }: { item: NewsItem }) {
  const when = timeAgo(item.publishedAt);
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold", CATEGORY_STYLE[item.category])}>{item.category}</span>
      <span>{item.source}{when ? ` · ${when}` : ""}</span>
    </div>
  );
}

function StoryActions({ item }: { item: NewsItem }) {
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-2">
      <ImpactLink item={item} />
      <SendButton attachment={{ kind: "article", path: item.url, title: item.title, subtitle: item.source, image: item.imageUrl }} />
    </div>
  );
}

function ImpactLink({ item }: { item: NewsItem }) {
  if (!item.movie) return null;
  return (
    <Link href={`/movies/${item.movie.id}`} className="inline-flex items-center gap-1 rounded-full border border-[var(--neon-cyan)]/40 bg-[var(--neon-cyan)]/10 px-2.5 py-1 text-xs font-semibold text-[var(--neon-cyan)] hover:bg-[var(--neon-cyan)]/20">
      <Zap className="size-3" /> Fantasy impact: {item.movie.title}
    </Link>
  );
}

function LeadStory({ item }: { item: NewsItem }) {
  return (
    <article className="group relative min-h-[360px] overflow-hidden rounded-3xl border border-white/10">
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="absolute inset-0">
        <Art item={item} />
      </a>
      <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black via-black/60 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 space-y-3 p-6 sm:p-8">
        <Meta item={item} />
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="block text-2xl font-extrabold leading-tight hover:underline sm:text-3xl">
          {item.title}
        </a>
        {item.excerpt && <p className="line-clamp-2 max-w-2xl text-sm text-white/75">{item.excerpt}</p>}
        <StoryActions item={item} />
      </div>
    </article>
  );
}

function BigCard({ item }: { item: NewsItem }) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] transition hover:border-white/25">
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="block aspect-video overflow-hidden">
        <Art item={item} />
      </a>
      <div className="space-y-2 p-5">
        <Meta item={item} />
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="block text-lg font-bold leading-snug hover:underline">{item.title}</a>
        {item.excerpt && <p className="line-clamp-2 text-sm text-muted-foreground">{item.excerpt}</p>}
        <StoryActions item={item} />
      </div>
    </article>
  );
}

function Row({ item }: { item: NewsItem }) {
  return (
    <article className="group flex gap-5 border-b border-white/8 py-5">
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="aspect-[4/3] w-32 shrink-0 overflow-hidden rounded-xl sm:w-48">
        <Art item={item} />
      </a>
      <div className="min-w-0 flex-1 space-y-1.5">
        <Meta item={item} />
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="block text-base font-bold leading-snug hover:underline sm:text-lg">{item.title}</a>
        {item.excerpt && <p className="line-clamp-2 text-sm text-muted-foreground">{item.excerpt}</p>}
        <StoryActions item={item} />
      </div>
    </article>
  );
}

function CrewCard({ href, kind, title, dek, who, score, poster }: { href: string; kind: string; title: string; dek: string; who: string; score?: number; poster?: string | null }) {
  return (
    <Link href={href} className="group relative flex gap-4 overflow-hidden rounded-2xl border border-white/10 bg-card p-4 transition hover:border-primary/60">
      <div className="min-w-0 flex-1">
        <p className="eyebrow text-[12px] text-primary">{kind}</p>
        <p className="mt-1 font-bold leading-snug group-hover:underline">{title}</p>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{dek}</p>
        <p className="mt-2 text-[11px] text-muted-foreground">{who}</p>
      </div>
      {score !== undefined && (
        <div className="relative flex w-16 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl bg-black/40">
          {poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poster} alt="" className="absolute inset-0 size-full object-cover opacity-40" />
          )}
          <Star className="relative size-4 fill-[oklch(0.82_0.16_80)] text-[oklch(0.82_0.16_80)]" />
          <span className="relative text-xl font-black tabular-nums">{score.toFixed(1)}</span>
        </div>
      )}
    </Link>
  );
}
