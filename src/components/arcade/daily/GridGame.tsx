"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Loader2, RotateCcw, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MovieGuessBox, shareResult } from "./MovieGuessBox";
import { ShareToLobby } from "@/components/arcade/ShareToLobby";
import { gridAnswersAction, gridGuessAction, gridPracticeAction, gridRarityAction, recordDailyGameAction, type GridKeys } from "@/app/actions/daily-games";
import { GRID_GUESSES, gridFromKeys } from "@/utils/daily-games";
import { recordDailyPlay } from "@/utils/streak";
import { cn } from "@/lib/utils";

/** A filled square: the movie and its poster (kept so a return visit shows the same board). */
type Pick = { id: string; title: string; poster: string | null };
interface Saved { day: string; picks: Record<string, Pick>; used: number }
const KEY = (day: string) => `grid2:${day}`;
const cellKey = (r: number, c: number) => `${r}${c}`;
const newSeed = () => Math.random().toString(36).slice(2, 12);

export function GridGame({ day, daily, options, practice }: { day: string; daily: GridKeys; options: Array<[string, string]>; practice: boolean }) {
  const [keys, setKeys] = useState<GridKeys | null>(practice ? null : daily);
  const grid = useMemo(() => (keys ? gridFromKeys(keys.rows, keys.cols) : null), [keys]);
  const labels = useMemo(() => new Map(options), [options]);
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [used, setUsed] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [miss, setMiss] = useState<string | null>(null);
  const [rarity, setRarity] = useState<{ players: number; pct: Record<string, number> } | null>(null);
  const [answers, setAnswers] = useState<Awaited<ReturnType<typeof gridAnswersAction>> | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [shared, setShared] = useState<string | null>(null);
  const [busy, start] = useTransition();

  // Daily: pick up where you left off on this device. Practice: a fresh grid.
  useEffect(() => {
    if (practice) {
      void gridPracticeAction(newSeed()).then(setKeys);
      return;
    }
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
  const ids = Object.fromEntries(Object.entries(picks).map(([k, p]) => [k, p.id]));

  useEffect(() => {
    if (!over || practice || rarity) return;
    void gridRarityAction(day, ids).then(setRarity);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, practice, rarity, day]);

  const guess = (id: string) => {
    if (!open || over || busy || !keys) return;
    const cell = open;
    start(async () => {
      const res = await gridGuessAction(day, cell, id, practice ? keys : undefined);
      const nextPicks = res.correct ? { ...picks, [cell]: { id, title: res.title, poster: res.poster } } : picks;
      const nextUsed = used + 1;
      setUsed(nextUsed);
      if (res.correct) {
        setPicks(nextPicks);
        setOpen(null);
        setMiss(null);
      } else {
        setMiss(`${labels.get(id) ?? "That one"} ${res.missing ? "might fit, but its scores aren't loaded yet. Try another" : "doesn't fit"}.`);
      }
      const done = nextUsed >= GRID_GUESSES || Object.keys(nextPicks).length === 9;
      if (done) setOpen(null);
      if (practice) return;
      try {
        localStorage.setItem(KEY(day), JSON.stringify({ day, picks: nextPicks, used: nextUsed } satisfies Saved));
      } catch {}
      if (done) {
        recordDailyPlay();
        void recordDailyGameAction("grid_daily", day, Object.keys(nextPicks).length, Object.fromEntries(Object.entries(nextPicks).map(([k, p]) => [k, p.id])));
      }
    });
  };

  const again = () => {
    setKeys(null);
    setPicks({});
    setUsed(0);
    setAnswers(null);
    setShowAnswers(false);
    void gridPracticeAction(newSeed()).then(setKeys);
  };

  const toggleAnswers = () => {
    setShowAnswers((s) => !s);
    if (!answers && keys) void gridAnswersAction(day, practice ? keys : undefined).then(setAnswers);
  };

  if (!grid) {
    return (
      <div className="grid h-64 place-items-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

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
              const p = picks[k];
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!!p || over}
                  onClick={() => {
                    setOpen(k);
                    setMiss(null);
                  }}
                  className={cn("relative aspect-[2/3] overflow-hidden rounded-xl border bg-card transition", !p && !over && "hover:border-primary")}
                  aria-label={p ? p.title : `${row.label}, ${col.label}`}
                >
                  {p && (
                    <>
                      {p.poster ? <Image src={p.poster} alt="" fill sizes="120px" className="object-cover" /> : <span className="p-1 text-xs">{p.title}</span>}
                      {rarity?.pct[k] != null && <span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-[10px] font-semibold text-white">{rarity.pct[k]}%</span>}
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
            <Button variant="ghost" onClick={toggleAnswers}>{showAnswers ? "Hide answers" : "See answers"}</Button>
            {practice ? (
              <Button onClick={again}><RotateCcw className="size-4" /> New grid</Button>
            ) : (
              <Button variant="outline" onClick={async () => setShared(await shareResult(`FlicksPicks Movie Grid ${day}: ${filled} of 9${rareScore != null ? `, rarity ${rareScore}` : ""}`))}>
                <Share2 className="size-4" /> {shared === "copied" ? "Copied" : "Share"}
              </Button>
            )}
          </div>
          {!practice && (
            <div className="flex justify-center">
              <ShareToLobby game="grid_daily" roundKey={day} />
            </div>
          )}
          {showAnswers && (
            <div className="space-y-2 text-left text-xs text-muted-foreground">
              {!answers && <Loader2 className="mx-auto size-4 animate-spin" />}
              {answers?.map((a) => (
                <p key={a.cell}>
                  <span className="font-medium text-foreground">{grid.rows[+a.cell[0]].label} · {grid.cols[+a.cell[1]].label}:</span> {a.titles.join(", ")}
                  {a.total > a.titles.length && ` and ${a.total - a.titles.length} more`}
                </p>
              ))}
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
              <MovieGuessBox onPick={guess} disabled={busy} exclude={Object.values(ids)} options={options} />
              {miss && (
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                  <X className="mt-0.5 size-3.5 shrink-0" /> {miss} {GRID_GUESSES - used} left.
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
