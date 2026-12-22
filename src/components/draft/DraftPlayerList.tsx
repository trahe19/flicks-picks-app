"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Bookmark, BookmarkCheck, Film, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { genreColor } from "@/utils/draft-format.utils";
import type { MovieWithStats } from "@/types/movie";

/**
 * Fantasy-football style player list: one row per available movie, sortable columns.
 * Click a row to open the movie's scouting card.
 */

type SortKey = "rank" | "title" | "release" | "studio" | "genre" | "runtime";

interface DraftPlayerListProps {
  movies: MovieWithStats[];
  /** Movie id → anticipation rank among available movies. */
  rankById: Map<string, number>;
  isMyTurn: boolean;
  disabled: boolean;
  queuedIds: Set<string>;
  onToggleQueue: (movieId: string) => void;
  onOpenMovie: (movie: MovieWithStats) => void;
  onDraft: (movie: MovieWithStats) => void;
}

const COLUMNS: Array<{ key: SortKey; label: string; className?: string }> = [
  { key: "rank", label: "Rank", className: "w-14" },
  { key: "title", label: "Movie" },
  { key: "release", label: "Release", className: "w-28" },
  { key: "studio", label: "Studio", className: "hidden md:table-cell w-44" },
  { key: "genre", label: "Genre", className: "hidden sm:table-cell w-32" },
  { key: "runtime", label: "Runtime", className: "hidden lg:table-cell w-20" },
];

function compare(a: MovieWithStats, b: MovieWithStats, key: SortKey, rankById: Map<string, number>) {
  switch (key) {
    case "rank":
      return (rankById.get(a.id) ?? 9999) - (rankById.get(b.id) ?? 9999);
    case "title":
      return a.title.localeCompare(b.title);
    case "release":
      return (a.release_date ?? "9999").localeCompare(b.release_date ?? "9999");
    case "studio":
      return (a.studio || "~").localeCompare(b.studio || "~");
    case "genre":
      return (a.genres[0] ?? "~").localeCompare(b.genres[0] ?? "~");
    case "runtime":
      return (a.runtime_minutes ?? 0) - (b.runtime_minutes ?? 0);
  }
}

export function DraftPlayerList({
  movies,
  rankById,
  isMyTurn,
  disabled,
  queuedIds,
  onToggleQueue,
  onOpenMovie,
  onDraft,
}: DraftPlayerListProps) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: "rank", asc: true });
  const [kind, setKind] = useState<"all" | "movie" | "actor" | "director">("all");
  const kindOf = (id: string) => (id.startsWith("actor:") ? "actor" : id.startsWith("director:") ? "director" : "movie");
  const hasTalent = useMemo(() => movies.some((m) => kindOf(m.id) !== "movie"), [movies]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ofKind = kind === "all" ? movies : movies.filter((m) => kindOf(m.id) === kind);
    const filtered = q
      ? ofKind.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            (m.studio ?? "").toLowerCase().includes(q) ||
            m.genres.some((g) => g.toLowerCase().includes(q))
        )
      : ofKind;
    const sorted = [...filtered].sort((a, b) => compare(a, b, sort.key, rankById));
    return sort.asc ? sorted : sorted.reverse();
  }, [movies, query, sort, rankById, kind]);

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: true }));
  }

  return (
    <div className="glass-card overflow-hidden rounded-xl">
      <div className="flex items-center gap-3 border-b border-white/8 px-4 py-2.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {hasTalent ? "Available" : "Available movies"}
        </span>
        <span className="text-xs text-muted-foreground">{rows.length}</span>
        <div className="relative ml-auto w-56">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, studio, genre"
            className="h-8 w-full rounded-md border border-white/10 bg-white/5 pl-8 pr-2 text-xs outline-none focus:border-[var(--neon-cyan)]/50"
          />
        </div>
      </div>

      {hasTalent && (
        <div className="flex gap-1 border-b border-white/8 px-4 py-2">
          {([
            { id: "all", label: "All" },
            { id: "movie", label: "Movies" },
            { id: "actor", label: "Actors" },
            { id: "director", label: "Directors" },
          ] as const).map((f) => (
            <button
              key={f.id}
              onClick={() => setKind(f.id)}
              className={cn("rounded-full px-3 py-1 text-xs font-semibold transition-colors", kind === f.id ? "bg-[var(--neon-cyan)] text-black" : "text-muted-foreground hover:text-foreground")}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      <div className="max-h-[70vh] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-[oklch(0.1_0_0)] text-[10px] uppercase tracking-wider text-muted-foreground">
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} className={cn("px-3 py-2 text-left font-semibold", c.className)}>
                  <button onClick={() => toggleSort(c.key)} className="flex items-center gap-1 hover:text-foreground">
                    {c.label}
                    {sort.key === c.key && (sort.asc ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                  </button>
                </th>
              ))}
              <th className="w-32 px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const queued = queuedIds.has(m.id);
              return (
                <tr
                  key={m.id}
                  onClick={() => onOpenMovie(m)}
                  className="cursor-pointer border-b border-white/5 transition-colors hover:bg-white/4"
                >
                  <td className="px-3 py-2 font-bold tabular-nums text-muted-foreground">{rankById.get(m.id) ?? "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-12 w-8 shrink-0 overflow-hidden rounded bg-white/5">
                        {m.poster_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.poster_url} alt="" className="size-full object-cover" />
                        ) : (
                          <Film className="m-auto mt-3.5 size-4 opacity-30" />
                        )}
                      </div>
                      <span className="font-semibold leading-tight">{m.title}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {m.release_date
                      ? new Date(`${m.release_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })
                      : "TBA"}
                  </td>
                  <td className="hidden truncate px-3 py-2 text-xs text-muted-foreground md:table-cell">{m.studio || "—"}</td>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    {m.genres[0] && (
                      <span className={cn("rounded-full border px-1.5 py-0.5 text-[10px]", genreColor(m.genres[0]))}>{m.genres[0]}</span>
                    )}
                  </td>
                  <td className="hidden px-3 py-2 text-xs text-muted-foreground lg:table-cell">
                    {m.runtime_minutes ? `${m.runtime_minutes}m` : "—"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleQueue(m.id);
                        }}
                        className={cn(
                          "flex size-7 items-center justify-center rounded transition-colors",
                          queued ? "bg-[var(--neon-gold)]/12 text-[var(--neon-gold)]" : "text-muted-foreground hover:bg-white/8"
                        )}
                        aria-label={queued ? "Remove from queue" : "Add to queue"}
                      >
                        {queued ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
                      </button>
                      {isMyTurn && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDraft(m);
                          }}
                          disabled={disabled}
                          className="cinematic-glow rounded px-2.5 py-1 text-[10px] font-bold disabled:opacity-40"
                          style={{ background: "linear-gradient(135deg, var(--neon-blue), var(--neon-cyan))", color: "oklch(0.06 0 0)" }}
                        >
                          Draft
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  No movies match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
