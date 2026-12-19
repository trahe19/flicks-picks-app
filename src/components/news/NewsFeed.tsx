"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Newspaper, Zap, PenLine, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_STYLE, timeAgo } from "./NewsCard";
import type { NewsCategory, NewsItem } from "@/services/news.service";
import type { EditorialPost } from "@/content/editorial";
import type { CrewReview } from "@/services/crew-reviews.service";

type Filter = "All" | "Crew" | "Fantasy impact" | NewsCategory;
const FILTERS: Filter[] = ["All", "Crew", "Fantasy impact", "Box Office", "Awards", "Trailers", "Casting", "Celebs", "Industry"];
const PAGE = 15;

/**
 * Substack-style single-column feed. Our own pieces (articles + crew reviews)
 * are pinned on top with a gold "FlicksPicks" byline; outside headlines follow.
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

  const showCrew = filter === "All" || filter === "Crew";
  const showStories = filter !== "Crew";

  return (
    <div className="space-y-6">
      <div className="sticky top-14 z-30 -mx-4 overflow-x-auto border-b border-white/10 bg-background/90 px-4 backdrop-blur">
        <div className="flex gap-5 text-sm">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => {
                setFilter(f);
                setShown(PAGE);
              }}
              className={cn("shrink-0 border-b-2 py-3 transition-colors", filter === f ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {f === "Crew" ? "From the crew" : f}
            </button>
          ))}
        </div>
      </div>

      {showCrew && (posts.length > 0 || reviews.length > 0) && (
        <section className="space-y-1">
          {posts.map((p) => (
            <Link key={p.slug} href={`/news/${p.slug}`} className="group flex gap-4 border-b border-white/8 py-5">
              <div className="min-w-0 flex-1">
                <CrewByline label={p.kind} who={p.author} when={p.date} />
                <h3 className="mt-1.5 text-lg font-bold leading-snug group-hover:underline sm:text-xl">{p.title}</h3>
                <p className="mt-1 line-clamp-2 text-[15px] text-muted-foreground">{p.dek}</p>
              </div>
              {p.score !== undefined && <ScoreTile score={p.score} />}
            </Link>
          ))}
          {reviews.map((r) => (
            <Link key={r.id} href={`/movies/${r.movieId}`} className="group flex gap-4 border-b border-white/8 py-5">
              <div className="min-w-0 flex-1">
                <CrewByline label="Review" who={r.author} when={r.createdAt.slice(0, 10)} />
                <h3 className="mt-1.5 text-lg font-bold leading-snug group-hover:underline">{r.movieTitle}</h3>
                <p className="mt-1 line-clamp-3 text-[15px] text-muted-foreground">“{r.review}”</p>
              </div>
              <ScoreTile score={r.score} poster={r.posterUrl} />
            </Link>
          ))}
          <p className="pt-2 text-[11px] text-muted-foreground">Crew ratings carry extra weight in the FlicksPicks score.</p>
        </section>
      )}

      {showStories && (
        <section>
          {stories.slice(0, shown).map((item, i) => (
            <div key={item.id}>
              {i === 5 && filter === "All" && <div className="border-b border-white/8 py-6">{trailers}</div>}
              <Story item={item} />
            </div>
          ))}
          {stories.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No stories here right now.</p>}
          {shown < stories.length && (
            <button onClick={() => setShown((s) => s + PAGE)} className="mx-auto mt-6 block rounded-full border px-5 py-2 text-sm hover:border-primary/60">
              Load more
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function Story({ item }: { item: NewsItem }) {
  const when = timeAgo(item.publishedAt);
  return (
    <article className="flex gap-4 border-b border-white/8 py-5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className={cn("rounded-full border px-1.5 py-px text-[10px] font-semibold", CATEGORY_STYLE[item.category])}>{item.category}</span>
          <span>{item.source}{when ? ` · ${when}` : ""}</span>
        </div>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-1.5 block text-[17px] font-bold leading-snug hover:underline">
          {item.title}
        </a>
        {item.excerpt && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.excerpt}</p>}
        {item.movie && (
          <Link href={`/movies/${item.movie.id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--neon-cyan)] hover:underline">
            <Zap className="size-3" /> Fantasy impact: {item.movie.title}
          </Link>
        )}
      </div>
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="size-20 shrink-0 overflow-hidden rounded-md bg-white/[0.04] sm:h-24 sm:w-32">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center"><Newspaper className="size-6 opacity-20" /></div>
        )}
      </a>
    </article>
  );
}

function CrewByline({ label, who, when }: { label: string; who: string; when: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="flex items-center gap-1 rounded-full bg-[oklch(0.82_0.16_80)]/15 px-2 py-0.5 font-semibold text-[oklch(0.82_0.16_80)]">
        <PenLine className="size-3" /> FlicksPicks {label}
      </span>
      <span className="text-muted-foreground">{who} · {when}</span>
    </div>
  );
}

function ScoreTile({ score, poster }: { score: number; poster?: string | null }) {
  return (
    <div className="relative size-20 shrink-0 overflow-hidden rounded-md bg-white/[0.04] sm:h-24 sm:w-24">
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="size-full object-cover opacity-60" />
      )}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <Star className="size-4 fill-[oklch(0.82_0.16_80)] text-[oklch(0.82_0.16_80)]" />
        <span className="text-2xl font-black tabular-nums">{score.toFixed(1)}</span>
      </div>
    </div>
  );
}
