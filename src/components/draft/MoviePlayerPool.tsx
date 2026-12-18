"use client";

import { useState, useMemo } from "react";
import { Search, Film, Bookmark, BookmarkCheck, SlidersHorizontal, X, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { genreColor } from "@/utils/draft-format.utils";
import type { MovieWithStats } from "@/types/movie";

// ── Types ─────────────────────────────────────────────────────────────────────

type SortKey = "popular" | "release" | "title";
type PoolKind = "movie" | "actor" | "director";

function kindOf(id: string): PoolKind {
  return id.startsWith("actor:") ? "actor" : id.startsWith("director:") ? "director" : "movie";
}

interface MoviePlayerPoolProps {
  movies: MovieWithStats[];
  draftedIds: string[];
  isMyTurn: boolean;
  disabled: boolean;
  queuedIds: Set<string>;
  onToggleQueue: (movieId: string) => void;
  onSelectMovie: (movie: MovieWithStats) => void;
  /** Click anywhere on a row to open the movie's scouting card. */
  onOpenMovie?: (movie: MovieWithStats) => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getAllGenres(movies: MovieWithStats[]): string[] {
  const set = new Set<string>();
  for (const m of movies) for (const g of m.genres ?? []) set.add(g);
  return Array.from(set).sort();
}

function applyFilters(
  movies: MovieWithStats[],
  query: string,
  genre: string,
  sortKey: SortKey,
  showDrafted: boolean,
  draftedIds: string[]
): MovieWithStats[] {
  let result = movies;

  if (!showDrafted) {
    const set = new Set(draftedIds);
    result = result.filter((m) => !set.has(m.id));
  }

  if (query.trim()) {
    const q = query.toLowerCase();
    result = result.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        (m.id.includes(":") && (m.overview ?? "").toLowerCase().includes(q)) ||
        m.genres?.some((g) => g.toLowerCase().includes(q)) ||
        String(m.release_year ?? "").includes(q)
    );
  }

  if (genre && genre !== "all") {
    result = result.filter((m) => m.genres?.includes(genre));
  }

  switch (sortKey) {
    case "title":      return [...result].sort((a, b) => a.title.localeCompare(b.title));
    case "popular":    return [...result].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    case "release":    return [...result].sort((a, b) => (a.release_date ?? "9999").localeCompare(b.release_date ?? "9999"));
    default:           return result;
  }
}

// ── Sub-component: single movie row ──────────────────────────────────────────

function MovieRow({
  movie,
  isDrafted,
  isQueued,
  isMyTurn,
  disabled,
  onToggleQueue,
  onSelect,
  onOpen,
}: {
  movie: MovieWithStats;
  isDrafted: boolean;
  isQueued: boolean;
  isMyTurn: boolean;
  disabled: boolean;
  onToggleQueue: () => void;
  onSelect: () => void;
  onOpen?: () => void;
}) {
  const firstGenre = movie.genres?.[0];

  return (
    <div
      onClick={onOpen}
      className={cn(
        "group flex items-center gap-3 px-4 py-2.5 border-b border-white/5 transition-colors",
        onOpen && "cursor-pointer",
        isDrafted
          ? "opacity-40"
          : isMyTurn
          ? "hover:bg-[var(--neon-cyan)]/6 cursor-pointer"
          : "hover:bg-white/4 cursor-default"
      )}
    >
      {/* Poster placeholder */}
      <div className="size-9 rounded bg-white/4 flex items-center justify-center shrink-0 overflow-hidden">
        {movie.poster_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={movie.poster_url} alt={movie.title} className="w-full h-full object-cover" />
        ) : (
          <Film className="size-4 opacity-30" />
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "text-sm font-semibold truncate",
            isDrafted
              ? "line-through text-muted-foreground"
              : isMyTurn
              ? "group-hover:text-[var(--neon-cyan)] transition-colors"
              : "text-foreground"
          )}
        >
          {movie.title}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5">
          {movie.release_date && (
            <span className="text-[10px] text-muted-foreground">
              {new Date(`${movie.release_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </span>
          )}
          {firstGenre && (
            <span
              className={cn(
                "text-[9px] px-1.5 py-0.5 rounded-full border",
                genreColor(firstGenre)
              )}
            >
              {firstGenre}
            </span>
          )}
          {movie.runtime_minutes && (
            <span className="text-[10px] text-muted-foreground">
              {movie.runtime_minutes}m
            </span>
          )}
        </div>
      </div>

      {/* Drafted badge */}
      {isDrafted && (
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/8 text-muted-foreground shrink-0">
          Drafted
        </span>
      )}

      {/* Actions */}
      {!isDrafted && (
        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          {/* Queue toggle */}
          <button
            onClick={(e) => { e.stopPropagation(); onToggleQueue(); }}
            className={cn(
              "size-7 rounded flex items-center justify-center transition-colors",
              isQueued
                ? "text-[var(--neon-gold)] bg-[var(--neon-gold)]/12"
                : "text-muted-foreground hover:text-foreground hover:bg-white/8"
            )}
            title={isQueued ? "Remove from queue" : "Add to queue"}
            aria-label={isQueued ? "Remove from queue" : "Add to queue"}
          >
            {isQueued ? (
              <BookmarkCheck className="size-3.5" />
            ) : (
              <Bookmark className="size-3.5" />
            )}
          </button>

          {/* Pick button */}
          {isMyTurn && (
            <button
              onClick={(e) => { e.stopPropagation(); onSelect(); }}
              disabled={disabled}
              className={cn(
                "text-[10px] font-bold px-2.5 py-1 rounded transition-all",
                disabled
                  ? "opacity-40 cursor-not-allowed"
                  : "cinematic-glow hover:scale-105"
              )}
              style={{
                background: "linear-gradient(135deg, var(--neon-blue), var(--neon-cyan))",
                color: "oklch(0.06 0 0)",
              }}
            >
              Draft
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function MoviePlayerPool({
  movies,
  draftedIds,
  isMyTurn,
  disabled,
  queuedIds,
  onToggleQueue,
  onSelectMovie,
  onOpenMovie,
}: MoviePlayerPoolProps) {
  const [query, setQuery]         = useState("");
  const [genre, setGenre]         = useState("all");
  const [sortKey, setSortKey]     = useState<SortKey>("popular");
  const [showDrafted, setShowDrafted] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [kind, setKind] = useState<PoolKind>("movie");

  // Movies, actors and directors share one list; talent ids look like "actor:<id>".
  const hasTalent = useMemo(() => movies.some((m) => kindOf(m.id) !== "movie"), [movies]);
  const ofKind = useMemo(() => movies.filter((m) => kindOf(m.id) === kind), [movies, kind]);
  const allGenres = useMemo(() => (kind === "movie" ? getAllGenres(ofKind) : []), [ofKind, kind]);
  const draftedSet = useMemo(() => new Set(draftedIds), [draftedIds]);

  const filtered = useMemo(
    () => applyFilters(ofKind, query, genre, sortKey, showDrafted, draftedIds),
    [ofKind, query, genre, sortKey, showDrafted, draftedIds]
  );
  const draftedOfKind = ofKind.filter((m) => draftedSet.has(m.id)).length;

  // Queued movies that are still available (not yet drafted)
  const queuedAvailable = useMemo(
    () => movies.filter((m) => queuedIds.has(m.id) && !draftedSet.has(m.id)),
    [movies, queuedIds, draftedSet]
  );

  return (
    <div
      className={cn(
        "glass-card rounded-xl overflow-hidden flex flex-col transition-all",
        isMyTurn && "neon-edge-cyan"
      )}
    >
      {/* ── Header ────────────────────────────────────────────────── */}
      <div
        className={cn(
          "px-4 py-2.5 border-b border-white/8 flex items-center gap-2 shrink-0",
          isMyTurn && "border-b-[var(--neon-cyan)]/25"
        )}
      >
        <Film
          className="size-3.5 shrink-0"
          style={{ color: isMyTurn ? "var(--neon-cyan)" : undefined }}
        />
        <p
          className={cn(
            "text-xs font-semibold uppercase tracking-wider",
            isMyTurn ? "text-[var(--neon-cyan)]" : "text-muted-foreground"
          )}
        >
          {isMyTurn ? "Draft Pool — Your Turn!" : "Draft Pool"}
        </p>
        <span className="text-xs text-muted-foreground ml-auto">
          {ofKind.length - draftedOfKind} available · {draftedOfKind} drafted
        </span>
        <button
          onClick={() => setShowFilters((v) => !v)}
          className={cn(
            "size-6 rounded flex items-center justify-center transition-colors ml-1",
            showFilters ? "bg-white/12 text-foreground" : "text-muted-foreground hover:text-foreground"
          )}
          aria-label="Toggle filters"
        >
          <SlidersHorizontal className="size-3.5" />
        </button>
      </div>

      {/* ── My Turn banner ────────────────────────────────────────── */}
      {isMyTurn && (
        <div
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold border-b border-white/5"
          style={{
            background: "linear-gradient(90deg, oklch(0.82 0.18 200 / 10%), transparent)",
            color: "var(--neon-cyan)",
          }}
        >
          <Zap className="size-3.5 animate-pulse shrink-0" />
          It&apos;s your turn — hover a movie to reveal the Draft button
        </div>
      )}

      {/* ── Movies / Actors / Directors ───────────────────────────── */}
      {hasTalent && (
        <div className="flex gap-1 border-b border-white/6 px-3 py-2 shrink-0">
          {(["movie", "actor", "director"] as const).map((k) => (
            <button
              key={k}
              onClick={() => {
                setKind(k);
                setGenre("all");
              }}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                kind === k ? "bg-[var(--neon-cyan)] text-black" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {k === "movie" ? "Movies" : k === "actor" ? "Actors" : "Directors"}
            </button>
          ))}
        </div>
      )}

      {/* ── Search ────────────────────────────────────────────────── */}
      <div className="px-3 py-2.5 border-b border-white/6 shrink-0">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder={kind === "movie" ? "Search movies by title or genre…" : `Search ${kind}s or their movies…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-white/6 rounded-lg pl-8 pr-8 py-2 text-sm placeholder:text-muted-foreground/60 border border-white/8 focus:outline-none focus:border-[var(--neon-cyan)]/50 focus:bg-white/8 transition-colors"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ── Filters (collapsible) ─────────────────────────────────── */}
      {showFilters && (
        <div className="px-3 py-2.5 border-b border-white/6 flex flex-wrap gap-2 shrink-0 bg-white/2">
          {/* Genre filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Genre:</span>
            <button
              onClick={() => setGenre("all")}
              className={cn(
                "text-[10px] px-2 py-1 rounded-full border transition-colors",
                genre === "all"
                  ? "bg-white/12 border-white/20 text-foreground"
                  : "border-white/8 text-muted-foreground hover:border-white/15"
              )}
            >
              All
            </button>
            {allGenres.map((g) => (
              <button
                key={g}
                onClick={() => setGenre(g === genre ? "all" : g)}
                className={cn(
                  "text-[10px] px-2 py-1 rounded-full border transition-colors",
                  genre === g
                    ? cn(genreColor(g), "opacity-100")
                    : "border-white/8 text-muted-foreground hover:border-white/15"
                )}
              >
                {g}
              </button>
            ))}
          </div>

          {/* Sort */}
          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Sort:</span>
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="text-[10px] bg-white/8 border border-white/10 rounded px-2 py-1 text-muted-foreground focus:outline-none"
            >
              <option value="popular">Most anticipated</option>
              <option value="release">Release date</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>

          {/* Show drafted toggle */}
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showDrafted}
              onChange={(e) => setShowDrafted(e.target.checked)}
              className="size-3 accent-[var(--neon-cyan)]"
            />
            <span className="text-[10px] text-muted-foreground">Show drafted</span>
          </label>
        </div>
      )}

      {/* ── Queue section (when turn + queue has movies) ───────────── */}
      {isMyTurn && queuedAvailable.length > 0 && (
        <div className="shrink-0 border-b border-white/8">
          <div className="px-4 py-2 flex items-center gap-2">
            <BookmarkCheck className="size-3.5" style={{ color: "var(--neon-gold)" }} />
            <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--neon-gold)" }}>
              Your Queue ({queuedAvailable.length})
            </span>
          </div>
          {queuedAvailable.map((m) => (
            <MovieRow
              key={m.id}
              movie={m}
              isDrafted={false}
              isQueued
              isMyTurn
              disabled={disabled}
              onToggleQueue={() => onToggleQueue(m.id)}
              onSelect={() => onSelectMovie(m)}
              onOpen={onOpenMovie ? () => onOpenMovie(m) : undefined}
            />
          ))}
        </div>
      )}

      {/* ── Movie list ────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto min-h-0" style={{ maxHeight: "480px" }}>
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
            <Film className="size-7 opacity-20" />
            <p className="text-sm">No movies match your filters</p>
            <button
              onClick={() => { setQuery(""); setGenre("all"); }}
              className="text-xs text-[var(--neon-cyan)] hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filtered.map((movie) => (
            <MovieRow
              key={movie.id}
              movie={movie}
              isDrafted={draftedSet.has(movie.id)}
              isQueued={queuedIds.has(movie.id)}
              isMyTurn={isMyTurn}
              disabled={disabled || draftedSet.has(movie.id)}
              onToggleQueue={() => onToggleQueue(movie.id)}
              onSelect={() => onSelectMovie(movie)}
              onOpen={onOpenMovie ? () => onOpenMovie(movie) : undefined}
            />
          ))
        )}
      </div>

      {/* ── Footer: result count ──────────────────────────────────── */}
      {filtered.length > 0 && (
        <div className="px-4 py-2 border-t border-white/6 shrink-0">
          <p className="text-[10px] text-muted-foreground">
            {filtered.length} movie{filtered.length !== 1 ? "s" : ""} shown
          </p>
        </div>
      )}
    </div>
  );
}
