"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildQuiz, quizKindLabel, QUIZ_LENGTH, QUIZ_SECONDS } from "@/utils/quiz";
import { quizAnswerAction, quizTimeoutAction } from "@/app/actions/duel";
import { quizPoints, quizTotal, type DuelMatch, type QuizDuelState } from "@/utils/duel";

/**
 * Quiz Duel: the same 10 questions on every screen at the same moment (2 to 4 players). Right
 * answers score 100, plus up to 50 for speed. Each question closes when everyone has answered or
 * the clock runs out, then everyone sees the answer and each other's picks before the next one.
 */
export function QuizDuel({ match, seat, posters, now, refresh }: { match: DuelMatch; seat: number; posters: Record<string, string>; now: () => number; refresh: () => Promise<void> }) {
  const s = match.state as QuizDuelState;
  const questions = useMemo(() => buildQuiz(`duel-${match.seed}`, posters), [match.seed, posters]);
  const [t, setT] = useState(() => now());
  const [picked, setPicked] = useState<{ q: number; a: string } | null>(null);
  const timedOut = useRef(-1);
  const names = match.players.map((p, i) => (i === seat ? "You" : p.name));
  // You first, then everyone else in seat order.
  const order = [seat, ...match.players.map((_, i) => i).filter((i) => i !== seat)];
  const others = order.slice(1);

  useEffect(() => {
    const iv = setInterval(() => setT(now()), 200);
    return () => clearInterval(iv);
  }, [now]);

  const q = s.q;
  const live = q >= 0 && q < QUIZ_LENGTH && t >= s.qStart;
  const elapsed = live ? t - s.qStart : 0;
  const left = Math.max(0, Math.ceil(QUIZ_SECONDS - elapsed / 1000));

  // Clock ran out on this question: close it (either screen may; the server checks the time).
  useEffect(() => {
    if (!live || elapsed < QUIZ_SECONDS * 1000 + 500 || timedOut.current === q) return;
    timedOut.current = q;
    void quizTimeoutAction(match.id, q).then(refresh);
  }, [live, elapsed, q, match.id, refresh]);

  // Scores count finished questions only (the other player's current pick stays hidden).
  const done = Math.max(0, Math.min(q, QUIZ_LENGTH));
  const totals = s.answers.map((list) => quizTotal(list.slice(0, done)));

  const answer = (a: string) => {
    if (!live || picked?.q === q || s.answers[seat][q]) return;
    setPicked({ q, a });
    void quizAnswerAction(match.id, q, a, a === questions[q].answer, elapsed).then(refresh);
  };

  const header = (
    <div className={cn("grid gap-2 sm:gap-3", order.length > 2 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
      {order.map((i) => (
        <div key={i} className={cn("rounded-xl border p-3", i === seat ? "border-primary/50 bg-primary/5" : "bg-card/40")}>
          <p className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">{names[i]}</p>
          <p className="text-2xl font-black tabular-nums">{totals[i]}</p>
          <div className="mt-1 flex gap-1">
            {Array.from({ length: QUIZ_LENGTH }, (_, n) => {
              const x = n < done ? s.answers[i][n] : null;
              return <span key={n} className={cn("h-1.5 flex-1 rounded-full", n >= done ? "bg-muted" : x?.ok ? "bg-emerald-400" : "bg-rose-400/70")} />;
            })}
          </div>
        </div>
      ))}
    </div>
  );

  if (q < 0) return null;

  // Between questions: the countdown, or the last answer with both picks.
  if (!live) {
    const secs = Math.max(1, Math.ceil((s.qStart - t) / 1000));
    if (q === 0) {
      return (
        <div className="space-y-4">
          {header}
          <div className="rounded-2xl border bg-card/40 p-10 text-center">
            <p className="text-sm text-muted-foreground">First question in</p>
            <p className="text-6xl font-black tabular-nums text-primary">{secs}</p>
          </div>
        </div>
      );
    }
    const pq = questions[q - 1];
    return (
      <div className="space-y-4">
        {header}
        <div className="space-y-3 rounded-2xl border bg-card/40 p-5">
          <p className="text-sm text-muted-foreground">{pq.prompt}</p>
          <p className="text-lg font-bold text-emerald-300">{pq.answer}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {order.map((i) => {
              const x = s.answers[i][q - 1];
              return (
                <div key={i} className="flex items-center gap-2 rounded-lg bg-black/30 px-3 py-2 text-sm">
                  {x?.ok ? <Check className="size-4 text-emerald-400" /> : <X className="size-4 text-rose-400" />}
                  <span className="font-semibold">{names[i]}:</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{x?.a ?? "No answer"}</span>
                  <span className="font-bold tabular-nums">+{quizPoints(x)}</span>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">{pq.fact}</p>
          {q < QUIZ_LENGTH && <p className="text-center text-xs text-muted-foreground">Next question in {secs}…</p>}
        </div>
      </div>
    );
  }

  const cur = questions[q];
  const mine = s.answers[seat][q]?.a ?? (picked?.q === q ? picked.a : undefined);
  const inCount = others.filter((i) => !!s.answers[i][q]).length;
  const waitingOn = others.filter((i) => !s.answers[i][q]).map((i) => names[i]);
  return (
    <div className="space-y-4">
      {header}
      <div className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-white/8">
        <div className="flex items-center justify-between text-sm">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{quizKindLabel(cur.kind)}</span>
          <span className="flex items-center gap-3 tabular-nums text-muted-foreground">
            <span>{q + 1}/{QUIZ_LENGTH}</span>
            <span className={cn("flex items-center gap-1", left <= 5 && "text-rose-400")}>
              <Clock className="size-3.5" /> {left}
            </span>
          </span>
        </div>
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          {cur.image && (
            <div className="relative w-32 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cur.image} alt="" className={cn("aspect-[2/3] w-full object-cover", cur.blur && "scale-110 blur-md")} />
            </div>
          )}
          <div className="w-full space-y-3">
            <p className="text-lg font-semibold">{cur.prompt}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {cur.options.map((o) => (
                <button
                  key={o}
                  disabled={mine !== undefined}
                  onClick={() => answer(o)}
                  className={cn(
                    "rounded-xl border px-4 py-3 text-left text-sm font-medium transition",
                    mine === undefined && "hover:border-primary/60 hover:bg-white/5",
                    mine === o && "border-primary bg-primary/15 text-primary",
                    mine !== undefined && mine !== o && "opacity-50",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {mine !== undefined
                ? waitingOn.length
                  ? `Locked in. Waiting for ${waitingOn.join(", ")}…`
                  : "Everyone's in. Revealing…"
                : inCount
                  ? `${inCount === others.length && others.length === 1 ? names[others[0]] + " has" : `${inCount} of ${others.length} have`} answered. Quick!`
                  : "Faster right answers score more."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
