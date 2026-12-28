"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Search, Star } from "lucide-react";
import type { MovieWithStats } from "@/types/movie";
import { MONTH_SHORT, releaseMonth } from "@/utils/month-colors";
import { cn } from "@/lib/utils";

type Tab = "players" | "queue" | "team" | "board";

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
  board: React.ReactNode;
  order: React.ReactNode;
}

/**
 * The draft room on a phone: a clear "you're on the clock" moment, big posters with one-tap
 * Draft, your queue, and your roster with its open months always in view. (Desktop keeps the
 * full board layout.)
 */
export function MobileDraft({ available, rankById, isMyTurn, disabled, queue, onToggleQueue, onOpenMovie, onDraft, myPicks, months, rounds, onClockName, board, order }: Props) {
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
  const list = useMemo(() => {
    const base = tab === "queue" ? available.filter((m) => queue.has(m.id)) : available;
    const s = q.trim().toLowerCase();
    return (s ? base.filter((m) => m.title.toLowerCase().includes(s)) : base).slice(0, 120);
  }, [available, queue, tab, q]);

  return (
    <div className="space-y-4 lg:hidden">
      {isMyTurn ? (
        <div className="rounded-2xl bg-primary px-4 py-3 text-primary-foreground">
          <p className="font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">You&apos;re on the clock</p>
          <p className="text-sm opacity-80">Tap Draft on a movie.{open.length ? ` Still open: ${open.map((m) => MONTH_SHORT[m]).join(", ")}.` : ""}</p>
        </div>
      ) : onClockName ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{onClockName}</span> is picking.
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

      <nav className="sticky top-14 z-20 -mx-4 flex border-b bg-background/90 px-4 backdrop-blur" aria-label="Draft">
        {(
          [
            ["players", "Players"],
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
          {tab === "players" && (
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search movies" className="w-full rounded-full border bg-background py-2 pl-9 pr-4 text-sm" />
            </label>
          )}
          {list.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{tab === "queue" ? "Star movies to line them up here." : "No movies match."}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
              {list.map((m) => {
                const mo = releaseMonth(m.release_date);
                const queued = queue.has(m.id);
                return (
                  <li key={m.id} className="min-w-0">
                    <button onClick={() => onOpenMovie(m)} className="relative block aspect-[2/3] w-full overflow-hidden rounded-lg bg-white/5">
                      {m.poster_url ? <Image src={m.poster_url} alt={m.title} fill sizes="50vw" className="object-cover" unoptimized /> : <span className="flex size-full items-center justify-center p-2 text-center text-xs">{m.title}</span>}
                      <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">#{rankById.get(m.id) ?? "–"}</span>
                    </button>
                    <div className="mt-1.5 flex items-start gap-1">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{m.title}</p>
                        <p className={cn("text-xs", mo && !covered.has(mo) ? "text-primary" : "text-muted-foreground")}>{mo ? MONTH_SHORT[mo] : "TBA"}</p>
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
          {myPicks.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Your picks show up here.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-3">
              {myPicks.map((p) => (
                <li key={p.id} className="min-w-0">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5">
                    {p.poster_url ? <Image src={p.poster_url} alt={p.title} fill sizes="33vw" className="object-cover" unoptimized /> : <span className="flex size-full items-center justify-center p-2 text-center text-xs">{p.title}</span>}
                  </div>
                  <p className="mt-1 truncate text-xs">{p.title}</p>
                </li>
              ))}
            </ul>
          )}
          {open.length > 0 && <p className="text-sm text-muted-foreground">Still open: {open.map((m) => MONTH_SHORT[m]).join(", ")}</p>}
          {order}
        </div>
      )}

      {tab === "board" && <div className="-mx-4 overflow-x-auto px-4">{board}</div>}
    </div>
  );
}
