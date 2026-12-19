"use client";

import { useState } from "react";
import { Award } from "lucide-react";
import { GENRE_LABEL, type AllTimeMovie, type GoatGenre } from "@/content/all-time-movies";
import type { GoatBreakdown } from "@/utils/goat";
import { Poster } from "@/components/arcade/GoatDraft";
import { cn } from "@/lib/utils";

type Ranked = AllTimeMovie & { score: GoatBreakdown };
const FILTERS: (GoatGenre | "all")[] = ["all", "action", "comedy", "drama", "horror", "scifi", "family"];
const PAGE = 25;

export function AllTimeGreats({ movies, posters }: { movies: Ranked[]; posters: Record<string, string> }) {
  const [genre, setGenre] = useState<GoatGenre | "all">("all");
  const [shown, setShown] = useState(PAGE);
  const list = genre === "all" ? movies : movies.filter((m) => m.genres.includes(genre));
  const podium = list.slice(0, 3);
  const rest = list.slice(3, shown);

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

      {/* Podium */}
      <div className="grid grid-cols-3 items-end gap-3 sm:gap-6">
        {[podium[1], podium[0], podium[2]].map((m, i) =>
          m ? (
            <div key={m.id} className={cn("text-center", i === 1 ? "order-2" : i === 0 ? "order-1" : "order-3")}>
              <div className="relative mx-auto" style={{ maxWidth: i === 1 ? 220 : 170 }}>
                <Poster src={posters[m.id]} title={m.title} className={cn("aspect-[2/3] w-full shadow-2xl", i === 1 && "ring-2 ring-[oklch(0.82_0.16_80)]")} />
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

      {/* List */}
      <ol className="divide-y rounded-2xl border">
        {rest.map((m, i) => (
          <li key={m.id} className="flex items-center gap-3 px-3 py-2.5 sm:gap-4 sm:px-4">
            <span className="w-7 text-right text-sm font-bold tabular-nums text-muted-foreground">{i + 4}</span>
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
      {shown < list.length && (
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
