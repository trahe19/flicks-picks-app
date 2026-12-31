"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Bookmark, BookmarkCheck, Film, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { genreColor } from "@/utils/draft-format.utils";
import type { MovieWithStats } from "@/types/movie";
import { tagPool } from "@/utils/draft-tags";
import { MONTH_SHORT, releaseMonth } from "@/utils/month-colors";

/**
 * Fantasy-football style player list: one row per available movie, sortable columns.
 * Click a row to open the movie's scouting card.
 */

type SortKey = "rank" | "title" | "proj" | "release" | "studio" | "genre";

interface DraftPlayerListProps {
  movies: MovieWithStats[];
  /** Movie id → projection rank among available movies (1 = most projected points). */
  rankById: Map<string, number>;
  /** Heading over the list ("Available", "Your queue"). */
  label?: string;
  /** Shown when the list is empty. */
  emptyText?: string;
  /** Season months your team still needs a starter for: those movies are highlighted. */
  openMonths?: number[];
  isMyTurn: boolean;
  disabled: boolean;
  queuedIds: Set<string>;
  onToggleQueue: (movieId: string) => void;
  onOpenMovie: (movie: MovieWithStats) => void;
  onDraft: (movie: MovieWithStats) => void;
}

const COLUMNS: Array<{ key: SortKey; label: string; className?: string }> = [
  { key: "rank", label: "#", className: "w-12" },
  { key: "title", label: "Name" },
  { key: "proj", label: "Proj. pts", className: "w-24 text-right" },
  { key: "release", label: "Opens", className: "w-24" },
  { key: "studio", label: "Studio", className: "hidden 2xl:table-cell w-40" },
  { key: "genre", label: "Genre", className: "hidden md:table-cell w-28" },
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
    case "proj":
      return (b.projected ?? 0) - (a.projected ?? 0);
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
  label,
  emptyText = "Nothing matches.",
  openMonths = [],
}: DraftPlayerListProps) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: "proj", asc: true });
  const [kind, setKind] = useState<"all" | "movie" | "actor" | "director">("all");
  const [month, setMonth] = useState<number | "all">("all");
  // Draw the top of the list first; hundreds of rows at once make the room slow to open.
  const [limit, setLimit] = useState(150);
  const [tag, setTag] = useState<"all" | "hits" | "academy" | "needs">("all");
  const open = useMemo(() => new Set(openMonths), [openMonths]);
  const fillsOpen = (m: MovieWithStats) => !m.id.includes(":") && open.has(releaseMonth(m.release_date) ?? -1);
  // Tags are worked out once per pool; months that actually have something in them.
  const tags = useMemo(() => tagPool(movies), [movies]);
  const monthsInPool = useMemo(
    () => [...new Set(movies.filter((m) => !m.id.includes(":")).map((m) => releaseMonth(m.release_date)).filter((x): x is number => x !== null))].sort((a, b) => a - b),
    [movies],
  );
  const kindOf = (id: string) => (id.startsWith("actor:") ? "actor" : id.startsWith("director:") ? "director" : "movie");
  const hasTalent = useMemo(() => movies.some((m) => kindOf(m.id) !== "movie"), [movies]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    // If the filter's kind isn't in the list any more (all filled, or none loaded), show everything:
    // a hidden filter must never leave the list empty.
    const k = kind !== "all" && movies.some((m) => kindOf(m.id) === kind) ? kind : "all";
    let ofKind = k === "all" ? movies : movies.filter((m) => kindOf(m.id) === k);
    if (month !== "all") ofKind = ofKind.filter((m) => !m.id.includes(":") && releaseMonth(m.release_date) === month);
    if (tag === "hits") ofKind = ofKind.filter((m) => tags.hits.has(m.id));
    if (tag === "academy") ofKind = ofKind.filter((m) => tags.academy.has(m.id));
    if (tag === "needs") ofKind = ofKind.filter(fillsOpen);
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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fillsOpen reads `open`
  }, [movies, query, sort, rankById, kind, month, tag, tags, open]);

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: true }));
  }

  return (
    <div className="scoreboard overflow-hidden">
      <div className="flex items-center gap-3 border-b border-white/8 px-4 py-2.5">
        <span className="eyebrow text-muted-foreground">
          {label ?? "Available"}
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
        <div className="border-b border-white/8 px-4 py-2"><div className="fp-pills">
          {([
            { id: "all", label: "All" },
            { id: "movie", label: "Movies" },
            { id: "actor", label: "Actors" },
            { id: "director", label: "Directors" },
          ] as const).map((f) => (
            <button type="button"
              key={f.id}
              onClick={() => setKind(f.id)}
              aria-current={kind === f.id ? "page" : undefined}
              className="fp-pill py-1 text-xs"
            >
              {f.label}
            </button>
          ))}
        </div></div>
      )}
      {/* Movie spots full: only people are left, and say so. */}
      {hasTalent && !movies.some((m) => kindOf(m.id) === "movie") && (
        <p className="border-b border-white/8 bg-primary/10 px-4 py-2 text-sm text-primary">Your movie spots are full. Now it&apos;s actors and directors.</p>
      )}
      {/* Scout by month, likely hits, or awards bait (movies only) */}
      {movies.some((m) => kindOf(m.id) === "movie") && (
      <div className="flex flex-wrap items-center gap-2 border-b border-white/8 px-4 py-2">
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="eyebrow">Month</span>
          <select value={month} onChange={(e) => setMonth(e.target.value === "all" ? "all" : Number(e.target.value))} className="rounded-full border border-white/15 bg-[#0d0a07] px-2.5 py-1 text-xs text-foreground">
            <option value="all">Any month</option>
            {monthsInPool.map((mo) => (
              <option key={mo} value={mo}>{MONTH_SHORT[mo]}</option>
            ))}
          </select>
        </label>
        <div className="fp-pills ml-auto">
          {([
            ["all", "Everything"],
            ...(open.size ? ([["needs", `Fills my open months · ${open.size}`]] as const) : []),
            ["hits", `Box office hits · ${tags.hits.size}`],
            ["academy", `Awards contenders · ${tags.academy.size}`],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTag(id)} aria-current={tag === id ? "page" : undefined} className="fp-pill py-1 text-xs">
              {label}
            </button>
          ))}
        </div>
      </div>
      )}
      <div className="max-h-[70vh] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-[#0d0a07] text-muted-foreground">
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} className={cn("eyebrow px-3 py-2 text-left", c.className)}>
                  <button onClick={() => toggleSort(c.key)} className={cn("flex items-center gap-1 hover:text-foreground", c.key === "proj" && "ml-auto")}>
                    {c.label}
                    {sort.key === c.key && (sort.asc ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                  </button>
                </th>
              ))}
              <th className="sticky right-0 w-28 bg-[#0d0a07] px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((m) => {
              const queued = queuedIds.has(m.id);
              return (
                <tr
                  key={m.id}
                  onClick={() => onOpenMovie(m)}
                  className="cursor-pointer border-b border-white/5 transition-colors hover:bg-white/4"
                >
                  <td className="num px-3 py-2 text-lg text-muted-foreground">{rankById.get(m.id) ?? "—"}</td>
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
                      <span className="min-w-0">
                        <span className="block font-semibold leading-tight">{m.title}</span>
                        {m.id.includes(":") && <span className="eyebrow text-[11px] text-muted-foreground">{m.id.startsWith("actor:") ? "Actor" : "Director"}</span>}
                        {(tags.hits.has(m.id) || tags.academy.has(m.id)) && (
                          <span className="mt-0.5 flex gap-1">
                            {tags.hits.has(m.id) && <span className="eyebrow rounded-sm bg-[#40e0ff]/15 px-1.5 text-[10px] text-[#7fe9ff]">Hit</span>}
                            {tags.academy.has(m.id) && <span className="eyebrow rounded-sm bg-primary/15 px-1.5 text-[10px] text-primary">Awards</span>}
                          </span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="num px-3 py-2 text-right text-xl text-primary">{m.projected != null ? m.projected.toFixed(1) : "—"}</td>
                  <td className={cn("px-3 py-2 text-xs", fillsOpen(m) ? "font-semibold text-primary" : "text-muted-foreground")}>
                    {fillsOpen(m) && <span className="eyebrow block text-[10px]">Fills {MONTH_SHORT[releaseMonth(m.release_date)!]}</span>}
                    {m.release_date
                      ? new Date(`${m.release_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })
                      : "TBA"}
                  </td>
                  <td className="hidden truncate px-3 py-2 text-xs text-muted-foreground 2xl:table-cell">{m.studio || "—"}</td>
                  <td className="hidden px-3 py-2 md:table-cell">
                    {m.genres[0] && (
                      <span className={cn("rounded-full border px-1.5 py-0.5 text-[10px]", genreColor(m.genres[0]))}>{m.genres[0]}</span>
                    )}
                  </td>
                  {/* Pinned to the right edge so Draft is always in view, however wide the table gets. */}
                  <td className="sticky right-0 bg-[#0d0a07] px-3 py-2 shadow-[-12px_0_12px_-8px_rgba(0,0,0,0.8)]">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleQueue(m.id);
                        }}
                        className={cn(
                          "flex size-7 items-center justify-center rounded transition-colors",
                          queued ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-white/8"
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
                          className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground disabled:opacity-40"
                        >
                          Draft
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length > limit && (
              <tr>
                <td colSpan={7} className="px-4 py-3 text-center">
                  <button type="button" onClick={() => setLimit((n) => n + 150)} className="rounded-full border border-white/15 px-4 py-1.5 text-sm font-medium hover:border-primary/60">
                    Show {Math.min(150, rows.length - limit)} more
                  </button>
                </td>
              </tr>
            )}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
