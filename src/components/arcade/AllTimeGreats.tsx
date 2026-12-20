"use client";

import { useMemo, useState } from "react";
import { Award, Search, X } from "lucide-react";
import { fuzzyRank } from "@/utils/fuzzy";
import { GENRE_LABEL, type AllTimeMovie, type GoatGenre } from "@/content/all-time-movies";
import type { GoatBreakdown } from "@/utils/goat";
import { Poster } from "@/components/arcade/GoatDraft";
import { cn } from "@/lib/utils";

type Ranked = AllTimeMovie & { score: GoatBreakdown };
const FILTERS: (GoatGenre | "all")[] = ["all", "action", "comedy", "drama", "horror", "scifi", "family"];
const PAGE = 25;

export function AllTimeGreats({ movies, posters, hofIds = [] }: { movies: Ranked[]; posters: Record<string, string>; hofIds?: string[] }) {
  const hof = useMemo(() => new Set(hofIds), [hofIds]);
  const [genre, setGenre] = useState<GoatGenre | "all">("all");
  const [shown, setShown] = useState(PAGE);
  const [query, setQuery] = useState("");
  const list = genre === "all" ? movies : movies.filter((m) => m.genres.includes(genre));
  // Searching keeps each movie's real rank in the current list (all genres or the chosen one).
  const rankOf = useMemo(() => new Map(list.map((m, i) => [m.id, i + 1])), [list]);
  const q = query.trim();
  const matches = q
    ? fuzzyRank(list, q, (m) => [m.title, String(m.year), m.director, m.lead, m.studio]).map((r) => r.item)
    : [];
  const podium = list.slice(0, 3);
  const rest = q ? matches.slice(0, shown) : list.slice(3, shown);
  const total = q ? matches.length : list.length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap justify-center gap-2">
        {FILTERS.map((g) => (
          <button
            key={g}
            onClick={() => {
              setGenre(g);
              setShown(PAGE);
            }}
            className={cn("rounded-full border px-3 py-1 text-sm", genre === g ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:border-primary/50")}
          >
            {g === "all" ? "All genres" : GENRE_LABEL[g]}
          </button>
        ))}
      </div>

      <div className="relative mx-auto max-w-md">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
          placeholder="Search a title, year, director or star"
          className="w-full rounded-full border bg-background py-2 pl-9 pr-9 text-sm"
          aria-label="Search the All-Time Greats"
        />
        {query && (
          <button onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
            <X className="size-4" />
          </button>
        )}
      </div>

      {q && (
        <p className="text-center text-sm text-muted-foreground">
          {matches.length ? `${matches.length} match${matches.length === 1 ? "" : "es"}` : `No movies match "${q}". It might not be on the list yet.`}
        </p>
      )}

      {/* Podium */}
      {!q && (
      <div className="grid grid-cols-3 items-end gap-3 sm:gap-6">
        {[podium[1], podium[0], podium[2]].map((m, i) =>
          m ? (
            <div key={m.id} className={cn("text-center", i === 1 ? "order-2" : i === 0 ? "order-1" : "order-3")}>
              <div className="relative mx-auto" style={{ maxWidth: i === 1 ? 220 : 170 }}>
                <Poster src={posters[m.id]} title={m.title} className={cn("aspect-[2/3] w-full shadow-2xl", hof.has(m.id) && "ring-2 ring-amber-300/90 shadow-[0_0_30px_rgba(251,191,36,0.3)]")} />
                <span className={cn("absolute -left-2 -top-2 flex size-9 items-center justify-center rounded-full text-sm font-black text-black", i === 1 ? "bg-[oklch(0.82_0.16_80)]" : "bg-muted-foreground")}>
                  {i === 1 ? 1 : i === 0 ? 2 : 3}
                </span>
              </div>
              <p className="mt-2 text-sm font-bold leading-tight sm:text-base">{m.title}</p>
              <p className="text-xs text-muted-foreground">{m.year} · {m.score.total} pts</p>
            </div>
          ) : (
            <div key={i} />
          ),
        )}
      </div>
      )}

      {/* List */}
      {rest.length > 0 && (
      <ol className="divide-y rounded-2xl border">
        {rest.map((m) => (
          <li key={m.id} className={cn("flex items-center gap-3 px-3 py-2.5 sm:gap-4 sm:px-4", hof.has(m.id) && "bg-amber-300/[0.07]")}>
            <span className="w-7 text-right text-sm font-bold tabular-nums text-muted-foreground">{rankOf.get(m.id)}</span>
            <Poster src={posters[m.id]} title={m.title} className="h-14 w-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {m.title} <span className="font-normal text-muted-foreground">({m.year})</span>
                {m.bp && <Award className="ml-1 inline size-3.5 text-[oklch(0.82_0.16_80)]" aria-label="Best Picture" />}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                ${m.adj.toLocaleString()}M adj. · RT {m.rt}% · IMDb {m.imdb} · {m.wins} Oscar{m.wins === 1 ? "" : "s"}
              </p>
            </div>
            <div className="hidden gap-3 text-right text-[11px] text-muted-foreground md:flex">
              <Stat label="Box office" v={m.score.boxOffice} />
              <Stat label="Critics" v={m.score.critics} />
              <Stat label="Audience" v={m.score.audience} />
              <Stat label="Awards" v={m.score.awards} />
            </div>
            <span className="w-14 text-right text-lg font-black tabular-nums">{m.score.total}</span>
          </li>
        ))}
      </ol>
      )}
      {(q ? shown < total : shown < list.length) && (
        <button onClick={() => setShown((s) => s + PAGE)} className="mx-auto block rounded-full border px-4 py-2 text-sm hover:border-primary/60">
          Show more
        </button>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Numbers are approximate. Missing a classic? Tell us with the Help button.
      </p>
    </div>
  );
}

function Stat({ label, v }: { label: string; v: number }) {
  return (
    <div className="w-14">
      <p className="font-semibold tabular-nums text-foreground">{v}</p>
      <p>{label}</p>
    </div>
  );
}
