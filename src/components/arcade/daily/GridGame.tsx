"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MovieGuessBox, shareResult } from "./MovieGuessBox";
import { gridRarityAction, recordDailyGameAction } from "@/app/actions/daily-games";
import { GRID_GUESSES, byId, gridAnswers, gridFor, gridFromKeys, movieLabel } from "@/utils/daily-games";
import { recordDailyPlay } from "@/utils/streak";
import { cn } from "@/lib/utils";

interface Saved { day: string; picks: Record<string, string>; used: number }
const KEY = (day: string) => `grid:${day}`;
const cellKey = (r: number, c: number) => `${r}${c}`;

export function GridGame({ day, rowKeys, colKeys, posters, practice }: { day: string; rowKeys: string[]; colKeys: string[]; posters: Record<string, string>; practice: boolean }) {
  const [practiceSeed, setPracticeSeed] = useState(() => Math.random().toString(36).slice(2));
  const grid = useMemo(() => (practice ? gridFor(`practice:${practiceSeed}`) : gridFromKeys(rowKeys, colKeys)), [practice, practiceSeed, rowKeys, colKeys]);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [used, setUsed] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [miss, setMiss] = useState<string | null>(null);
  const [rarity, setRarity] = useState<{ players: number; pct: Record<string, number> } | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [shared, setShared] = useState<string | null>(null);

  useEffect(() => {
    if (practice) return;
    /* eslint-disable react-hooks/set-state-in-effect -- this device's saved game, read after mount */
    try {
      const s = JSON.parse(localStorage.getItem(KEY(day)) ?? "null") as Saved | null;
      if (s) {
        setPicks(s.picks);
        setUsed(s.used);
      }
    } catch {}
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [day, practice]);

  const filled = Object.keys(picks).length;
  const over = used >= GRID_GUESSES || filled === 9;

  useEffect(() => {
    if (!over || practice || rarity) return;
    void gridRarityAction(day, picks).then(setRarity);
  }, [over, practice, rarity, day, picks]);

  const guess = (id: string) => {
    if (!open || over) return;
    const r = +open[0];
    const c = +open[1];
    const m = byId.get(id)!;
    const right = grid.rows[r].test(m) && grid.cols[c].test(m);
    const nextPicks = right ? { ...picks, [open]: id } : picks;
    const nextUsed = used + 1;
    setUsed(nextUsed);
    if (right) {
      setPicks(nextPicks);
      setOpen(null);
      setMiss(null);
    } else setMiss(movieLabel(m));
    if (!practice) {
      try {
        localStorage.setItem(KEY(day), JSON.stringify({ day, picks: nextPicks, used: nextUsed } satisfies Saved));
      } catch {}
      if (nextUsed >= GRID_GUESSES || Object.keys(nextPicks).length === 9) {
        recordDailyPlay();
        void recordDailyGameAction("grid_daily", day, Object.keys(nextPicks).length, nextPicks);
        setOpen(null);
      }
    } else if (nextUsed >= GRID_GUESSES) setOpen(null);
  };

  const again = () => {
    setPracticeSeed(Math.random().toString(36).slice(2));
    setPicks({});
    setUsed(0);
    setShowAnswers(false);
  };

  const rareScore = rarity ? Object.values(rarity.pct).reduce((a, b) => a + b, 0) + (9 - filled) * 100 : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{filled} of 9 filled</span>
        <span className="font-semibold tabular-nums">{GRID_GUESSES - used} {GRID_GUESSES - used === 1 ? "guess" : "guesses"} left</span>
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
              const k = cellKey(r, c);
              const id = picks[k];
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!!id || over}
                  onClick={() => {
                    setOpen(k);
                    setMiss(null);
                  }}
                  className={cn(
                    "relative aspect-[2/3] overflow-hidden rounded-xl border bg-card transition",
                    !id && !over && "hover:border-primary",
                  )}
                  aria-label={id ? movieLabel(byId.get(id)!) : `${row.label}, ${col.label}`}
                >
                  {id && (
                    <>
                      {posters[id] ? <Image src={posters[id]} alt="" fill sizes="120px" className="object-cover" /> : <span className="p-1 text-xs">{byId.get(id)!.title}</span>}
                      {rarity?.pct[k] != null && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-[10px] font-semibold text-white">{rarity.pct[k]}%</span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {over && (
        <div className="space-y-3 rounded-2xl border p-4 text-center">
          <p className="font-[family-name:var(--font-display)] text-2xl font-semibold">{filled} of 9</p>
          {rarity && rarity.players > 1 && (
            <p className="text-sm text-muted-foreground">
              Rarity score {rareScore} (lower is rarer). The % on each poster is the share of today&apos;s {rarity.players} players who picked it too.
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="ghost" onClick={() => setShowAnswers((s) => !s)}>{showAnswers ? "Hide answers" : "See answers"}</Button>
            {practice ? (
              <Button onClick={again}><RotateCcw className="size-4" /> New grid</Button>
            ) : (
              <Button variant="outline" onClick={async () => setShared(await shareResult(`FlicksPicks Movie Grid ${day}: ${filled} of 9${rareScore != null ? `, rarity ${rareScore}` : ""}`))}>
                <Share2 className="size-4" /> {shared === "copied" ? "Copied" : "Share"}
              </Button>
            )}
          </div>
          {showAnswers && (
            <div className="space-y-2 text-left text-xs text-muted-foreground">
              {grid.rows.map((row, r) =>
                grid.cols.map((col, c) => {
                  const all = gridAnswers(row, col);
                  return (
                    <p key={cellKey(r, c)}>
                      <span className="font-medium text-foreground">{row.label} · {col.label}:</span> {all.slice(0, 6).map((m) => m.title).join(", ")}
                      {all.length > 6 && ` and ${all.length - 6} more`}
                    </p>
                  );
                }),
              )}
            </div>
          )}
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="top-[15%] translate-y-0 sm:max-w-md">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">
                  {grid.rows[+open[0]].label} <span className="text-muted-foreground">·</span> {grid.cols[+open[1]].label}
                </DialogTitle>
              </DialogHeader>
              <MovieGuessBox onPick={guess} exclude={Object.values(picks)} />
              {miss && (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <X className="size-3.5" /> {miss} doesn&apos;t fit. {GRID_GUESSES - used} left.
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
