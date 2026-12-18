"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { NewsCard, CATEGORY_STYLE, timeAgo } from "./NewsCard";
import type { NewsCategory, NewsItem } from "@/services/news.service";

const FILTERS: Array<"All" | "Fantasy impact" | NewsCategory> = [
  "All", "Fantasy impact", "Box Office", "Awards", "Trailers", "Casting", "Celebs", "Industry",
];

/**
 * Filterable news layout: a lead story, a grid of cards, and a fantasy-football style
 * "news wire" column of quick headlines.
 */
export function NewsBoard({ items }: { items: NewsItem[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");

  const shown = useMemo(() => {
    if (filter === "All") return items;
    if (filter === "Fantasy impact") return items.filter((i) => i.movie);
    return items.filter((i) => i.category === filter);
  }, [items, filter]);

  const counts = useMemo(() => {
    const c = new Map<string, number>([["All", items.length], ["Fantasy impact", items.filter((i) => i.movie).length]]);
    for (const i of items) c.set(i.category, (c.get(i.category) ?? 0) + 1);
    return c;
  }, [items]);

  const [lead, ...rest] = shown;
  const grid = rest.slice(0, 12);
  const wire = items.slice(0, 15);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter news">
          {FILTERS.filter((f) => (counts.get(f) ?? 0) > 0 || f === "All").map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                filter === f ? "border-[var(--neon-cyan)] bg-[var(--neon-cyan)]/15 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground")}>
              {f} <span className="opacity-60">{counts.get(f) ?? 0}</span>
            </button>
          ))}
        </div>

        {lead ? <NewsCard item={lead} featured /> : <p className="text-sm text-muted-foreground">No stories in this category right now.</p>}

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {grid.map((item) => <NewsCard key={item.id} item={item} />)}
        </div>
      </div>

      {/* News wire — the quick-hit column, like a fantasy app's player news */}
      <aside className="h-fit rounded-xl border border-white/10 bg-white/[0.02] lg:sticky lg:top-20">
        <h2 className="border-b border-white/10 px-4 py-3 text-xs font-bold uppercase tracking-[0.18em]" style={{ color: "var(--neon-cyan)" }}>
          News wire
        </h2>
        <ul>
          {wire.map((i) => (
            <li key={i.id} className="border-b border-white/5 px-4 py-3 last:border-0">
              <div className="mb-1 flex items-center gap-2 text-[10px]">
                <span className={cn("rounded-full border px-1.5 py-px font-semibold", CATEGORY_STYLE[i.category])}>{i.category}</span>
                <span className="text-muted-foreground">{timeAgo(i.publishedAt) ?? i.source}</span>
              </div>
              <a href={i.url} target="_blank" rel="noopener noreferrer" className="line-clamp-3 text-xs font-medium leading-snug hover:underline">
                {i.title}
              </a>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
