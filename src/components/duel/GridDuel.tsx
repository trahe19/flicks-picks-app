"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MovieGuessBox } from "@/components/arcade/daily/MovieGuessBox";
import { RaceBoard, RaceCountdown } from "@/components/duel/RaceBoard";
import { gridDuelGuessAction, raceTimeoutAction } from "@/app/actions/duel";
import { gridFromKeys } from "@/utils/daily-games";
import { GRID_DUEL_GUESSES, gridDuelDone, type DuelMatch, type GridDuelState } from "@/utils/duel";

/**
 * Movie Grid race: the same grid on every screen, your own board. Most squares when everyone's done
 * (or the clock runs out) wins. You see how many squares the others have, not which movies.
 */
export function GridDuel({ match, seat, now, refresh, options }: { match: DuelMatch; seat: number; now: () => number; refresh: () => Promise<void>; options: Array<[string, string]> }) {
  const s = match.state as GridDuelState;
  const grid = useMemo(() => gridFromKeys(s.rows, s.cols), [s.rows, s.cols]);
  const labels = useMemo(() => new Map(options), [options]);
  const [t, setT] = useState(() => now());
  const [open, setOpen] = useState<string | null>(null);
  const [miss, setMiss] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const ended = useRef(false);
  const names = match.players.map((p) => p.name);

  useEffect(() => {
    const iv = setInterval(() => setT(now()), 250);
    return () => clearInterval(iv);
  }, [now]);

  const left = Math.max(0, Math.ceil((s.endsAt - t) / 1000));
  useEffect(() => {
    if (t < s.endsAt + 500 || ended.current) return;
    ended.current = true;
    void raceTimeoutAction(match.id).then(refresh);
  }, [t, s.endsAt, match.id, refresh]);

  const filled = s.picks.map((p) => Object.keys(p).length);
  const board = <RaceBoard names={names} seat={seat} scores={filled.map((n) => `${n}/9`)} notes={s.used.map((u, i) => (gridDuelDone(s, i) ? "Done" : `${GRID_DUEL_GUESSES - u} guesses left`))} />;

  if (t < s.startAt) return <div className="space-y-4">{board}<RaceCountdown secs={Math.ceil((s.startAt - t) / 1000)} label="Grid opens in" /></div>;

  const mine = s.picks[seat] ?? {};
  const done = gridDuelDone(s, seat);
  const guess = (id: string) => {
    if (!open || busy || done) return;
    const cell = open;
    start(async () => {
      const r = await gridDuelGuessAction(match.id, cell, id);
      if (r.correct) {
        setOpen(null);
        setMiss(null);
      } else setMiss(r.error ?? `${labels.get(id) ?? "That one"} doesn't fit.`);
      await refresh();
    });
  };
  const m = Math.floor(left / 60);
  const sec = String(left % 60).padStart(2, "0");

  return (
    <div className="space-y-4">
      {board}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{done ? "You're done. Waiting on the others…" : `${GRID_DUEL_GUESSES - s.used[seat]} guesses left`}</span>
        <span className={cn("flex items-center gap-1 tabular-nums", left <= 20 ? "text-rose-400" : "text-muted-foreground")}>
          <Clock className="size-3.5" /> {m}:{sec}
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,0.8fr)_repeat(3,minmax(0,1fr))] gap-1.5">
        <div />
        {grid.cols.map((c) => (
          <div key={c.key} className="flex min-h-14 items-end justify-center px-1 pb-1 text-center text-[11px] font-medium leading-tight sm:text-sm">{c.label}</div>
        ))}
        {grid.rows.map((row, r) => (
          <div key={row.key} className="contents">
            <div className="flex items-center justify-end pr-1 text-right text-[11px] font-medium leading-tight sm:text-sm">{row.label}</div>
            {grid.cols.map((col, c) => {
              const k = `${r}${c}`;
              const p = mine[k];
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!!p || done}
                  onClick={() => {
                    setOpen(k);
                    setMiss(null);
                  }}
                  className={cn("relative aspect-[2/3] overflow-hidden rounded-xl border bg-card transition", !p && !done && "hover:border-primary")}
                  aria-label={p ? p.title : `${row.label}, ${col.label}`}
                >
                  {p && (p.poster ? <Image src={p.poster} alt="" fill sizes="120px" className="object-cover" /> : <span className="p-1 text-xs">{p.title}</span>)}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="top-[15%] translate-y-0 sm:max-w-md">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">
                  {grid.rows[+open[0]].label} <span className="text-muted-foreground">·</span> {grid.cols[+open[1]].label}
                </DialogTitle>
              </DialogHeader>
              <MovieGuessBox onPick={guess} disabled={busy} exclude={Object.values(mine).map((p) => p.id)} options={options} />
              {miss && (
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                  <X className="mt-0.5 size-3.5 shrink-0" /> {miss} {GRID_DUEL_GUESSES - s.used[seat]} left.
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
