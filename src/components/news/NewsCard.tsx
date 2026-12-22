import Link from "next/link";
import { ArrowUpRight, Newspaper, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NewsCategory, NewsItem } from "@/services/news.service";

export const CATEGORY_STYLE: Record<NewsCategory, string> = {
  Indie: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  "Box Office": "border-[var(--neon-gold)]/40 bg-[var(--neon-gold)]/10 text-[var(--neon-gold)]",
  Awards: "border-[var(--neon-magenta)]/40 bg-[var(--neon-magenta)]/10 text-[var(--neon-magenta)]",
  Trailers: "border-[var(--neon-cyan)]/40 bg-[var(--neon-cyan)]/10 text-[var(--neon-cyan)]",
  Casting: "border-[var(--neon-blue)]/40 bg-[var(--neon-blue)]/10 text-[var(--neon-blue)]",
  Reviews: "border-pink-400/40 bg-pink-400/10 text-pink-300",
  Industry: "border-white/15 bg-white/5 text-muted-foreground",
};

export function timeAgo(iso: string | null): string | null {
  if (!iso) return null;
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

/** One headline. Links out to the outlet; "Fantasy impact" links to the movie's page here. */
export function NewsCard({ item, featured = false }: { item: NewsItem; featured?: boolean }) {
  const when = timeAgo(item.publishedAt);
  return (
    <article className={cn("glass-card group flex flex-col overflow-hidden rounded-xl", featured && "md:flex-row")}>
      <a href={item.url} target="_blank" rel="noopener noreferrer"
        className={cn("relative block shrink-0 overflow-hidden bg-white/[0.03]", featured ? "aspect-video md:aspect-auto md:w-1/2" : "aspect-video")}>
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex size-full items-center justify-center"><Newspaper className="size-8 opacity-20" /></div>
        )}
      </a>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center gap-2 text-[11px]">
          <span className={cn("rounded-full border px-2 py-0.5 font-semibold", CATEGORY_STYLE[item.category])}>{item.category}</span>
          <span className="text-muted-foreground">{item.source}{when ? ` · ${when}` : ""}</span>
        </div>
        <a href={item.url} target="_blank" rel="noopener noreferrer"
          className={cn("font-semibold leading-snug hover:underline", featured ? "text-xl" : "text-sm")}>
          {item.title}
        </a>
        {item.excerpt && <p className={cn("text-muted-foreground", featured ? "text-sm" : "line-clamp-2 text-xs")}>{item.excerpt}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-2 text-xs">
          {item.movie && (
            <Link href={`/movies/${item.movie.id}`}
              className="flex items-center gap-1 rounded-md border border-[var(--neon-cyan)]/40 bg-[var(--neon-cyan)]/10 px-2 py-1 font-semibold text-[var(--neon-cyan)]">
              <Zap className="size-3" /> Fantasy impact: {item.movie.title}
            </Link>
          )}
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-muted-foreground hover:text-foreground">
            Read on {item.source} <ArrowUpRight className="size-3" />
          </a>
        </div>
      </div>
    </article>
  );
}
