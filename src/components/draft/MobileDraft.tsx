"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Search, Star } from "lucide-react";
import type { MovieWithStats } from "@/types/movie";
import { MONTH_SHORT, releaseMonth } from "@/utils/month-colors";
import { cn } from "@/lib/utils";
import { tagPool } from "@/utils/draft-tags";

type Tab = "players" | "queue" | "team" | "board";

type Kind = "movie" | "actor" | "director";
const kindOf = (id: string): Kind => (id.startsWith("actor:") ? "actor" : id.startsWith("director:") ? "director" : "movie");
const KIND_LABEL: Record<Kind | "all", string> = { all: "All", movie: "Movies", actor: "Actors", director: "Directors" };

interface Props {
  available: MovieWithStats[];
  rankById: Map<string, number>;
  isMyTurn: boolean;
  disabled: boolean;
  queue: Set<string>;
  onToggleQueue: (id: string) => void;
  onOpenMovie: (m: MovieWithStats) => void;
  onDraft: (m: MovieWithStats) => void;
  myPicks: Array<{ id: string; title: string; poster_url: string | null; release_date: string | null }>;
  months: number[];
  rounds: number;
  /** Who's picking now, when it isn't you. */
  onClockName: string | null;
  /** Seconds left on the current pick (counts down here), and the round. */
  clock?: { key: number; seconds: number; round: number } | null;
  board: React.ReactNode;
  order: React.ReactNode;
  /** Your team as month slots. */
  team: React.ReactNode;
}

/**
 * The draft room on a phone: a clear "you're on the clock" moment, big posters with one-tap
 * Draft, your queue, and your roster with its open months always in view. (Desktop keeps the
 * full board layout.)
 */
export function MobileDraft({ available, rankById, isMyTurn, disabled, queue, onToggleQueue, onOpenMovie, onDraft, myPicks, months, rounds, onClockName, clock, board, order, team }: Props) {
  const [tab, setTab] = useState<Tab>("players");
  const [q, setQ] = useState("");
  const wasMyTurn = useRef(isMyTurn);

  // Your turn: a buzz (where phones allow it) and straight to the players.
  useEffect(() => {
    if (isMyTurn && !wasMyTurn.current) {
      try {
        navigator.vibrate?.([120, 60, 120]);
      } catch {
        /* not supported */
      }
      setTab("players");
    }
    wasMyTurn.current = isMyTurn;
  }, [isMyTurn]);

  const covered = useMemo(() => new Set(myPicks.map((p) => releaseMonth(p.release_date)).filter((m): m is number => m !== null)), [myPicks]);
  const open = months.filter((m) => !covered.has(m));
  // Everything together in projection order by default; one kind at a time from the pills.
  const [kind, setKind] = useState<Kind | "all">("all");
  const kinds = useMemo(() => (["movie", "actor", "director"] as Kind[]).filter((k) => available.some((m) => kindOf(m.id) === k)), [available]);
  // A role you've filled drops out of the pool; fall back to one that's still open.
  const shown: Kind | "all" = kind === "all" || kinds.includes(kind) ? kind : "all";
  const [month, setMonth] = useState<number | "all">("all");
  const [tag, setTag] = useState<"all" | "hits" | "academy">("all");
  const tags = useMemo(() => tagPool(available), [available]);
  const list = useMemo(() => {
    let base = tab === "queue" ? available.filter((m) => queue.has(m.id)) : available.filter((m) => shown === "all" || kindOf(m.id) === shown);
    if (tab === "players" && shown !== "actor" && shown !== "director" && (month !== "all" || tag !== "all")) {
      base = base.filter((m) => kindOf(m.id) === "movie");
      if (month !== "all") base = base.filter((m) => releaseMonth(m.release_date) === month);
      if (tag === "hits") base = base.filter((m) => tags.hits.has(m.id));
      if (tag === "academy") base = base.filter((m) => tags.academy.has(m.id));
    }
    const s = q.trim().toLowerCase();
    return (s ? base.filter((m) => m.title.toLowerCase().includes(s)) : base).slice(0, 120);
  }, [available, queue, tab, q, shown, month, tag, tags]);

  return (
    <div className="space-y-4 lg:hidden">
      {isMyTurn ? (
        <div className="rounded-2xl bg-primary px-4 py-3 text-primary-foreground">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">You&apos;re on the clock</p>
            {clock && <Countdown key={clock.key} seconds={clock.seconds} className="text-lg font-semibold tabular-nums" />}
          </div>
          <p className="text-sm opacity-80">Tap Draft on a movie.{open.length ? ` Still open: ${open.map((m) => MONTH_SHORT[m]).join(", ")}.` : ""}</p>
        </div>
      ) : onClockName ? (
        <p className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
          <span>
            <span className="font-semibold text-foreground">{onClockName}</span> is picking{clock ? ` · Round ${clock.round} of ${rounds}` : ""}.
          </span>
          {clock && <Countdown key={clock.key} seconds={clock.seconds} className="tabular-nums" />}
        </p>
      ) : null}

      {/* Your roster at a glance: a mark per season month. */}
      <div className="flex items-center justify-between gap-3">
        <ol className="flex gap-1" aria-label="Season months you've covered">
          {months.map((m) => (
            <li key={m} title={MONTH_SHORT[m]} className={cn("flex h-6 w-7 items-center justify-center rounded text-[9px] font-semibold uppercase", covered.has(m) ? "bg-primary/20 text-primary" : "bg-white/5 text-muted-foreground")}>
              {MONTH_SHORT[m].slice(0, 1)}
            </li>
          ))}
        </ol>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {myPicks.length}/{rounds} picks
        </span>
      </div>

      <nav className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 flex border-b bg-background px-4 " aria-label="Draft">
        {(
          [
            ["players", "Available"],
            ["queue", `Queue${queue.size ? ` ${queue.size}` : ""}`],
            ["team", "My team"],
            ["board", "Board"],
          ] as Array<[Tab, string]>
        ).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined} className={cn("-mb-px flex-1 border-b-2 py-2.5 text-sm font-medium", tab === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground")}>
            {label}
          </button>
        ))}
      </nav>

      {(tab === "players" || tab === "queue") && (
        <div className="space-y-3">
          {tab === "players" && kinds.length > 0 && !kinds.includes("movie") && (
            <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">Your movie spots are full. Now it&apos;s actors and directors.</p>
          )}
          {tab === "players" && kinds.length > 1 && (
            <div className="flex gap-1.5" role="tablist" aria-label="Pick a movie, actor or director">
              {(["all", ...kinds] as Array<Kind | "all">).map((k) => (
                <button key={k} role="tab" aria-selected={shown === k} onClick={() => setKind(k)} className={cn("rounded-full px-3 py-1 text-sm font-medium", shown === k ? "bg-primary text-primary-foreground" : "bg-white/5 text-muted-foreground")}>
                  {KIND_LABEL[k]}
                </button>
              ))}
            </div>
          )}
          {tab === "players" && (shown === "movie" || shown === "all") && (
            <div className="flex items-center gap-2 overflow-x-auto">
              <select value={month} onChange={(e) => setMonth(e.target.value === "all" ? "all" : Number(e.target.value))} aria-label="Month" className="shrink-0 rounded-full border border-white/15 bg-[#0c0608] px-3 py-1.5 text-sm">
                <option value="all">Any month</option>
                {months.map((mo) => (
                  <option key={mo} value={mo}>{MONTH_SHORT[mo]}{covered.has(mo) ? "" : " · open"}</option>
                ))}
              </select>
              {([
                ["hits", "Box office hits"],
                ["academy", "Awards contenders"],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setTag(tag === id ? "all" : id)} aria-pressed={tag === id} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", tag === id ? "bg-primary text-primary-foreground" : "bg-white/5 text-muted-foreground")}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === "players" && (
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={shown === "all" ? "Search movies and people" : `Search ${KIND_LABEL[shown].toLowerCase()}`} className="w-full rounded-full border bg-background py-2 pl-9 pr-4 text-sm" />
            </label>
          )}
          {list.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{tab === "queue" ? "Star movies to line them up here." : shown === "all" ? "Nothing matches." : `No ${KIND_LABEL[shown].toLowerCase()} match.`}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
              {list.map((m) => {
                const mo = releaseMonth(m.release_date);
                const queued = queue.has(m.id);
                return (
                  <li key={m.id} className="min-w-0">
                    <button onClick={() => onOpenMovie(m)} className="relative block aspect-[2/3] w-full overflow-hidden rounded-lg bg-white/5">
                      {m.poster_url ? <Image src={m.poster_url} alt={m.title} fill sizes="50vw" className="object-cover" unoptimized /> : <span className="flex size-full items-center justify-center p-2 text-center text-xs">{m.title}</span>}
                      <span className="num absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 text-sm text-white">#{rankById.get(m.id) ?? "–"}</span>
                      {m.projected != null && (
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-2 pb-1.5 pt-5 text-right">
                          <span className="num text-xl text-primary">{m.projected.toFixed(1)}</span>
                          <span className="eyebrow ml-1 text-[10px] text-white/70">proj</span>
                        </span>
                      )}
                    </button>
                    <div className="mt-1.5 flex items-start gap-1">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{m.title}</p>
                        <p className={cn("text-xs", mo && !covered.has(mo) ? "text-primary" : "text-muted-foreground")}>{kindOf(m.id) === "actor" ? "Actor" : kindOf(m.id) === "director" ? "Director" : mo ? MONTH_SHORT[mo] : "TBA"}</p>
                      </div>
                      <button onClick={() => onToggleQueue(m.id)} aria-label={queued ? `Remove ${m.title} from queue` : `Queue ${m.title}`} className="p-1">
                        <Star className={cn("size-4", queued ? "fill-primary text-primary" : "text-muted-foreground")} />
                      </button>
                    </div>
                    {isMyTurn && (
                      <button onClick={() => onDraft(m)} disabled={disabled} className="mt-1.5 w-full rounded-full bg-primary py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                        Draft
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {tab === "team" && (
        <div className="space-y-4">
          {team}
          {order}
        </div>
      )}

      {tab === "board" && <div className="-mx-4 overflow-x-auto px-4">{board}</div>}
    </div>
  );
}

/** Seconds left on the pick, counting down. Remounted (by key) for each new pick. */
function Countdown({ seconds, className }: { seconds: number; className?: string }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const id = setInterval(() => setLeft((t) => Math.max(0, t - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className={className}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}
