"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MovieGuessBox } from "@/components/arcade/daily/MovieGuessBox";
import { RaceBoard, RaceCountdown } from "@/components/duel/RaceBoard";
import { framesDuelGuessAction, framesDuelTimeoutAction } from "@/app/actions/duel";
import {
  FRAMES_DUEL_ROUNDS,
  FRAMES_DUEL_TRIES,
  FRAMES_ROUND_MS,
  FRAMES_STILL_MS,
  framesPoints,
  framesSettled,
  framesTotal,
  type DuelMatch,
  type FramesDuelState,
} from "@/utils/duel";

/**
 * Frame by Frame race: three movies, the same stills on every screen. A new still unlocks every few
 * seconds; name it first for the most points. Three guesses a movie.
 */
export function FramesDuel({ match, seat, now, refresh, options }: { match: DuelMatch; seat: number; now: () => number; refresh: () => Promise<void>; options: Array<[string, string]> }) {
  const s = match.state as FramesDuelState;
  const [t, setT] = useState(() => now());
  const [busy, start] = useTransition();
  const [miss, setMiss] = useState<string | null>(null);
  const closed = useRef(-1);
  const names = match.players.map((p) => p.name);
  const labels = new Map(options);

  useEffect(() => {
    const iv = setInterval(() => setT(now()), 250);
    return () => clearInterval(iv);
  }, [now]);

  const r = s.round;
  const live = r < FRAMES_DUEL_ROUNDS && t >= s.rStart;
  const elapsed = live ? t - s.rStart : 0;
  const unlocked = Math.min(s.stills[r]?.length ?? 0, 1 + Math.floor(elapsed / FRAMES_STILL_MS));
  const left = Math.max(0, Math.ceil((FRAMES_ROUND_MS - elapsed) / 1000));
  const [view, setView] = useState<{ r: number; i: number } | null>(null);
  const shown = view?.r === r ? Math.min(view.i, unlocked - 1) : unlocked - 1;

  // Clock ran out: close the round (any screen may; the server checks the time).
  useEffect(() => {
    if (!live || elapsed < FRAMES_ROUND_MS + 500 || closed.current === r) return;
    closed.current = r;
    void framesDuelTimeoutAction(match.id, r).then(refresh);
  }, [live, elapsed, r, match.id, refresh]);

  const done = Math.min(r, FRAMES_DUEL_ROUNDS);
  const totals = s.results.map((list) => framesTotal(list.slice(0, done)));
  const notes = s.results.map((list) => {
    const x = list[r];
    if (!live) return null;
    return x?.ok ? "Got it" : x && x.tries >= FRAMES_DUEL_TRIES ? "Out of guesses" : x?.tries ? `${x.tries} missed` : "Thinking…";
  });
  const board = <RaceBoard names={names} seat={seat} scores={totals} notes={notes} />;

  // Before a round, or between rounds: the countdown, or the last answer with everyone's result.
  if (!live) {
    const secs = Math.ceil((s.rStart - t) / 1000);
    if (r === 0) return <div className="space-y-4">{board}<RaceCountdown secs={secs} label="First movie in" /></div>;
    const prev = s.revealed[r - 1];
    return (
      <div className="space-y-4">
        {board}
        <div className="flex items-center gap-4 rounded-2xl border bg-card/40 p-5">
          {prev?.poster && <Image src={prev.poster} alt="" width={64} height={96} className="h-24 w-16 shrink-0 rounded-md object-cover" />}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sm text-muted-foreground">Movie {r} of {FRAMES_DUEL_ROUNDS} was</p>
            <p className="font-[family-name:var(--font-display)] text-xl font-semibold leading-tight">{prev?.label ?? "…"}</p>
            <ul className="space-y-0.5 text-xs">
              {s.results.map((list, i) => {
                const x = list[r - 1];
                return (
                  <li key={i} className="flex items-center gap-1.5">
                    {x?.ok ? <Check className="size-3.5 text-primary" /> : <X className="size-3.5 text-muted-foreground" />}
                    <span className="font-medium">{i === seat ? "You" : names[i]}</span>
                    <span className="text-muted-foreground">{x?.ok ? `in ${(x.ms / 1000).toFixed(1)}s` : "missed"}</span>
                    <span className="ml-auto tabular-nums">+{framesPoints(x)}</span>
                  </li>
                );
              })}
            </ul>
            {r < FRAMES_DUEL_ROUNDS && <p className="text-xs text-muted-foreground">Next movie in {Math.max(1, secs)}…</p>}
          </div>
        </div>
      </div>
    );
  }

  const mine = s.results[seat]?.[r] ?? null;
  const settled = framesSettled(mine);
  const guess = (id: string | null) => {
    if (busy || settled) return;
    start(async () => {
      const res = await framesDuelGuessAction(match.id, r, id);
      setMiss(res.error ?? (res.correct ? null : `${id ? labels.get(id) ?? "That one" : "Skipped"}: not it.`));
      await refresh();
    });
  };

  return (
    <div className="space-y-4">
      {board}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Movie {r + 1} of {FRAMES_DUEL_ROUNDS}</span>
        <span className={cn("flex items-center gap-1 tabular-nums", left <= 5 ? "text-rose-400" : "text-muted-foreground")}>
          <Clock className="size-3.5" /> {left}
        </span>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
        {s.stills[r]?.[shown] && <Image key={s.stills[r][shown]} src={s.stills[r][shown]} alt={`Still ${shown + 1}`} fill sizes="(max-width: 768px) 100vw, 768px" className="object-cover" priority />}
        <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white">
          Still {shown + 1} of {s.stills[r]?.length ?? 0}
        </span>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {(s.stills[r] ?? []).map((_, i) => (
          <button
            key={i}
            type="button"
            disabled={i >= unlocked}
            onClick={() => setView({ r, i })}
            className={cn("h-8 rounded-lg border text-xs font-semibold", i === shown && "border-primary text-primary", i >= unlocked && "opacity-35")}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {mine?.ok ? (
        <p className="rounded-xl border border-primary/40 bg-primary/10 p-3 text-center text-sm font-semibold text-primary">Got it! +{framesPoints(mine)}. Waiting on the others…</p>
      ) : settled ? (
        <p className="rounded-xl border p-3 text-center text-sm text-muted-foreground">Out of guesses for this one. The answer shows when the round ends.</p>
      ) : (
        <div className="space-y-2">
          <MovieGuessBox onPick={guess} disabled={busy} placeholder="Name the movie" options={options} />
          <p className="text-xs text-muted-foreground">
            {miss ? `${miss} ` : ""}
            {FRAMES_DUEL_TRIES - (mine?.tries ?? 0)} {FRAMES_DUEL_TRIES - (mine?.tries ?? 0) === 1 ? "guess" : "guesses"} left. A new still every {FRAMES_STILL_MS / 1000} seconds. Faster scores more.
          </p>
        </div>
      )}
    </div>
  );
}
