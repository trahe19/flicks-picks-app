"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Check, Loader2, RotateCcw, Share2, SkipForward, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MovieGuessBox, shareResult } from "./MovieGuessBox";
import { ShareToLobby } from "@/components/arcade/ShareToLobby";
import { framesGuessAction, framesPracticeAction, framesRevealAction, recordDailyGameAction } from "@/app/actions/daily-games";
import { FRAMES_TRIES } from "@/utils/daily-games";
import { recordDailyPlay } from "@/utils/streak";
import { cn } from "@/lib/utils";

type Guess = { id: string | null; correct: boolean };
type Answer = NonNullable<Awaited<ReturnType<typeof framesRevealAction>>>;
interface Saved { day: string; guesses: Guess[] }

const KEY = (day: string) => `frames2:${day}`;

export function FramesGame({ day: serverDay, stills: dailyStills, practice, options }: { day: string; stills: string[]; practice: boolean; options: Array<[string, string]> }) {
  const labels = useMemo(() => new Map(options), [options]);
  const day = serverDay;
  const [seed, setSeed] = useState<string | null>(null);
  const [stills, setStills] = useState(dailyStills);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [view, setView] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, start] = useTransition();
  const [shared, setShared] = useState<string | null>(null);

  const won = guesses.some((g) => g.correct);
  const done = won || guesses.length >= FRAMES_TRIES;
  const shown = Math.min(stills.length, done ? stills.length : guesses.length + 1);

  // Daily: pick up where you left off on this device.
  useEffect(() => {
    if (practice) return;
    /* eslint-disable react-hooks/set-state-in-effect -- this device's saved game, read after mount */
    try {
      const saved = JSON.parse(localStorage.getItem(KEY(day)) ?? "null") as Saved | null;
      if (saved?.guesses?.length) {
        setGuesses(saved.guesses);
        setView(Math.min(saved.guesses.length, FRAMES_TRIES - 1));
      }
    } catch {}
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [day, practice]);

  // Practice: a fresh movie.
  const newPractice = () => {
    const s = Math.random().toString(36).slice(2, 10);
    setSeed(s);
    setGuesses([]);
    setAnswer(null);
    setView(0);
    setStills([]);
    start(async () => setStills(await framesPracticeAction(day, s)));
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first practice movie, once
    if (practice) newPractice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practice]);

  // Show the answer once it's over.
  useEffect(() => {
    if (!done || answer) return;
    void framesRevealAction(day, seed ?? undefined).then(setAnswer);
  }, [done, answer, day, seed]);

  const submit = (id: string | null) => {
    if (done || busy) return;
    start(async () => {
      const correct = id ? (await framesGuessAction(day, id, seed ?? undefined)).correct : false;
      const next = [...guesses, { id, correct }];
      setGuesses(next);
      const over = correct || next.length >= FRAMES_TRIES;
      setView(over ? Math.min(next.length - 1, FRAMES_TRIES - 1) : next.length);
      if (!practice) {
        try {
          localStorage.setItem(KEY(day), JSON.stringify({ day, guesses: next } satisfies Saved));
        } catch {}
        if (over) {
          recordDailyPlay();
          void recordDailyGameAction("frames_daily", day, correct ? next.length : 0);
        }
      }
    });
  };

  if (!stills.length) {
    return (
      <div className="grid aspect-video place-items-center rounded-2xl bg-card text-sm text-muted-foreground">
        {busy ? <Loader2 className="size-5 animate-spin" /> : "Today's stills didn't load. Try again in a minute."}
      </div>
    );
  }

  const shareText = `FlicksPicks Frame by Frame ${day}: ${won ? `got it in ${guesses.length} of ${FRAMES_TRIES}` : `missed it`}`;

  return (
    <div className="space-y-4">
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
        <Image key={stills[view]} src={stills[view]} alt={`Still ${view + 1}`} fill sizes="(max-width: 768px) 100vw, 768px" className="object-cover" priority />
        <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white">
          Still {view + 1} of {FRAMES_TRIES}
        </span>
      </div>

      {/* Stills you've unlocked; tap to look again. */}
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: FRAMES_TRIES }, (_, i) => {
          const g = guesses[i];
          const open = i < shown;
          return (
            <button
              key={i}
              type="button"
              disabled={!open}
              onClick={() => setView(i)}
              aria-label={`Still ${i + 1}`}
              className={cn(
                "flex h-9 items-center justify-center rounded-lg border text-xs font-semibold transition",
                view === i && "border-primary text-primary",
                !open && "opacity-35",
                g?.correct && "border-primary bg-primary text-primary-foreground",
              )}
            >
              {g ? g.correct ? <Check className="size-4" /> : <X className="size-4 text-muted-foreground" /> : i + 1}
            </button>
          );
        })}
      </div>

      {!done ? (
        <div className="space-y-2">
          <MovieGuessBox onPick={submit} disabled={busy} exclude={guesses.map((g) => g.id).filter(Boolean) as string[]} placeholder="Name the movie" options={options} />
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{FRAMES_TRIES - guesses.length} {FRAMES_TRIES - guesses.length === 1 ? "guess" : "guesses"} left. Each miss shows another still.</span>
            <Button variant="ghost" size="sm" onClick={() => submit(null)} disabled={busy}>
              <SkipForward className="size-4" /> Skip
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4 rounded-2xl border p-4">
          {answer?.poster && <Image src={answer.poster} alt="" width={64} height={96} className="h-24 w-16 shrink-0 rounded-md object-cover" />}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm text-muted-foreground">{won ? `Got it in ${guesses.length}.` : "Not this time. It was"}</p>
            <p className="font-[family-name:var(--font-display)] text-xl font-semibold leading-tight">{answer?.label ?? "…"}</p>
            {answer && <p className="text-xs text-muted-foreground">{answer.director} · {answer.lead}</p>}
          </div>
          {practice ? (
            <Button onClick={newPractice} disabled={busy}>
              <RotateCcw className="size-4" /> Next
            </Button>
          ) : (
            <Button variant="outline" onClick={async () => setShared(await shareResult(shareText))}>
              <Share2 className="size-4" /> {shared === "copied" ? "Copied" : "Share"}
            </Button>
          )}
        </div>
      )}

      {done && !practice && (
        <div className="flex justify-center">
          <ShareToLobby game="frames_daily" roundKey={day} />
        </div>
      )}

      {guesses.some((g) => !g.correct) && (
        <ul className="space-y-1 text-sm text-muted-foreground">
          {guesses.filter((g) => !g.correct).map((g, i) => (
            <li key={i} className="flex items-center gap-2">
              <X className="size-3.5" /> {g.id ? labels.get(g.id) ?? "" : "Skipped"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
