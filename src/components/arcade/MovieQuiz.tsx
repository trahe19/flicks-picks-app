"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, Clock, RotateCcw, Share2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildQuiz, quizKindLabel, QUIZ_LENGTH, QUIZ_SECONDS, type QuizQuestion } from "@/utils/quiz";
import { easternDay, recordDailyPlay } from "@/utils/streak";
import { myQuizScoreAction, recordQuizAction } from "@/app/actions/challenge";
import { ShareToLobby } from "@/components/arcade/ShareToLobby";

/** Your progress on a day's quiz, with the questions you got (so the score always matches them). */
type Saved = { day: string; answers: Array<string | null>; done: boolean; questions?: QuizQuestion[] };
const key = (day: string) => `quiz-daily-${day}`;
const subscribe = () => () => {};

function load(day: string): Saved | null {
  try {
    const raw = localStorage.getItem(key(day));
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

/**
 * The Movie Quiz. Daily: same 10 questions for everyone, one play a day, progress saves, counts for
 * stats and the streak. Practice: a fresh random quiz every time, unlimited, nothing saved.
 */
export function MovieQuiz({ posters, practice = false }: { posters: Record<string, string>; practice?: boolean }) {
  const day = useSyncExternalStore(subscribe, () => easternDay(), () => "");
  const [round, setRound] = useState(0);
  if (!day) return <div className="h-96 animate-pulse rounded-2xl bg-card" />;
  if (practice) {
    return <QuizRun key={`p-${round}`} day={day} seed={`practice-${day}-${round}`} practice posters={posters} onAgain={() => setRound((n) => n + 1)} />;
  }
  return <QuizRun key={day} day={day} seed={day} posters={posters} />;
}

function QuizRun({ day, seed, posters, practice = false, onAgain }: { day: string; seed: string; posters: Record<string, string>; practice?: boolean; onAgain?: () => void }) {
  // Practice: a random salt per run, so every practice quiz is new.
  const [salt] = useState(() => (practice ? String(Math.random()) : ""));
  // The questions you already started on this device, if any (they never change under you).
  const [saved] = useState<Saved | null>(() => (practice ? null : load(day)));
  // Saved before questions were kept with the answers: the server's score is the true one.
  const legacy = !!saved && saved.answers.length > 0 && !saved.questions;
  const built = useMemo(() => buildQuiz(seed + salt, posters), [seed, salt, posters]);
  const [questions] = useState<QuizQuestion[] | null>(() => saved?.questions ?? null);
  const qs = questions ?? built;
  const [answers, setAnswers] = useState<Array<string | null>>(() => saved?.answers ?? []);
  const [serverScore, setServerScore] = useState<number | null>(null);
  const [left, setLeft] = useState(QUIZ_SECONDS);
  const [copied, setCopied] = useState(false);
  const i = answers.length;
  const done = i >= QUIZ_LENGTH;
  const q = qs[Math.min(i, qs.length - 1)];
  const [revealed, setRevealed] = useState<string | null | undefined>(undefined); // undefined = not answered yet
  // Nothing is timed until you press Start.
  const [started, setStarted] = useState(false);
  const score = answers.filter((a, n) => a === qs[n]?.answer).length;

  // Save progress (with the questions) so leaving the page doesn't lose it.
  useEffect(() => {
    if (practice || legacy) return;
    try {
      localStorage.setItem(key(day), JSON.stringify({ day, answers, done, questions: qs } satisfies Saved));
    } catch {
      /* storage blocked */
    }
    if (!done) return;
    recordDailyPlay();
    recordQuizAction(day, score).catch(() => {});
  }, [day, answers, done, score, practice, legacy, qs]);

  // An older save: show the score the server kept (today's questions may have shifted since).
  useEffect(() => {
    if (!legacy || !done) return;
    let live = true;
    void myQuizScoreAction(day).then((n) => live && setServerScore(n));
    return () => {
      live = false;
    };
  }, [legacy, done, day]);

  // Clock: running out counts as a miss.
  useEffect(() => {
    if (!started || done || revealed !== undefined) return;
    if (left <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- time's up
      setRevealed(null);
      return;
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left, done, revealed, started]);

  const next = () => {
    setAnswers((a) => [...a, revealed ?? null]);
    setRevealed(undefined);
    setLeft(QUIZ_SECONDS);
  };

  if (!done && !started) {
    return (
      <div className="space-y-4 rounded-2xl bg-card p-8 text-center ring-1 ring-white/8">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{practice ? "Practice quiz" : "Today's quiz"}</p>
        <p className="text-2xl font-black">{i > 0 ? `Question ${i + 1} of ${QUIZ_LENGTH} is next` : `${QUIZ_LENGTH} qs, ${QUIZ_SECONDS} seconds each`}</p>
        <p className="text-sm text-muted-foreground">The clock starts when you press Start.</p>
        <button onClick={() => setStarted(true)} className="rounded-full bg-primary px-8 py-3 text-base font-bold text-primary-foreground shadow-lg transition hover:scale-[1.03]">
          {i > 0 ? "Continue" : "Start"}
        </button>
      </div>
    );
  }

  if (done && practice) {
    return (
      <div className="space-y-5 rounded-2xl bg-card p-6 text-center ring-1 ring-white/8">
        <p className="text-sm text-muted-foreground">Practice score</p>
        <p className="font-[family-name:var(--font-display)] text-6xl font-semibold text-primary">{score}/{QUIZ_LENGTH}</p>
        <button onClick={onAgain} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">
          <RotateCcw className="size-4" /> New practice quiz
        </button>
        <ol className="space-y-1.5 text-left text-sm">
          {qs.map((qq, n) => (
            <li key={n} className="flex gap-2">
              {answers[n] === qq.answer ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" /> : <X className="mt-0.5 size-4 shrink-0 text-rose-400" />}
              <span>
                {qq.prompt} <span className="font-semibold">{qq.answer}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (done && legacy) {
    return (
      <div className="space-y-4 rounded-2xl bg-card p-6 text-center ring-1 ring-white/8">
        <p className="text-sm text-muted-foreground">Today&apos;s score</p>
        <p className="font-[family-name:var(--font-display)] text-6xl font-semibold text-primary">{serverScore === null ? "…" : `${serverScore}/${QUIZ_LENGTH}`}</p>
        <div>
          <ShareToLobby game="quiz_daily" roundKey={day} />
        </div>
        <p className="text-xs text-muted-foreground">
          New questions at midnight. Want more now?{" "}
          <Link href="/arcade/quiz?mode=practice" className="font-medium text-primary hover:underline">Play a practice quiz</Link>
        </p>
      </div>
    );
  }

  if (done) {
    const right = answers.map((a, n) => a === qs[n]?.answer);
    const grid = right.map((r) => (r ? "●" : "○")).join("");
    const share = `FlicksPicks Movie Quiz ${day}\n${score}/${QUIZ_LENGTH} ${grid}\nflicks-picks-app.vercel.app/arcade/quiz`;
    return (
      <div className="space-y-5 rounded-2xl bg-card p-6 text-center ring-1 ring-white/8">
        <p className="text-sm text-muted-foreground">Today&apos;s score</p>
        <p className="font-[family-name:var(--font-display)] text-6xl font-semibold text-primary">{score}/{QUIZ_LENGTH}</p>
        {/* Ten marks: gold for right, an empty ring for wrong. */}
        <ol className="flex justify-center gap-2" aria-label={`${score} of ${QUIZ_LENGTH} right`}>
          {right.map((r, i) => (
            <li key={i} className={r ? "size-2.5 rounded-full bg-primary" : "size-2.5 rounded-full ring-1 ring-inset ring-white/30"} />
          ))}
        </ol>
        <button
          onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ text: share });
              else {
                await navigator.clipboard.writeText(share);
                setCopied(true);
              }
            } catch {
              /* cancelled */
            }
          }}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Share2 className="size-4" /> {copied ? "Copied!" : "Share your score"}
        </button>
        <div>
          <ShareToLobby game="quiz_daily" roundKey={day} detail={grid} />
        </div>
        <p className="text-xs text-muted-foreground">
          New qs at midnight. Want more now?{" "}
          <Link href="/arcade/quiz?mode=practice" className="font-medium text-primary hover:underline">Play a practice quiz</Link>
        </p>
        <ol className="space-y-1.5 text-left text-sm">
          {qs.map((qq, n) => (
            <li key={n} className="flex gap-2">
              {answers[n] === qq.answer ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" /> : <X className="mt-0.5 size-4 shrink-0 text-rose-400" />}
              <span>
                {qq.prompt} <span className="font-semibold">{qq.answer}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-white/8">
      <div className="flex items-center justify-between text-sm">
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{quizKindLabel(q.kind)}</span>
        <span className="flex items-center gap-3 tabular-nums text-muted-foreground">
          <span>{i + 1}/{QUIZ_LENGTH}</span>
          <span className={cn("flex items-center gap-1", left <= 5 && revealed === undefined && "text-rose-400")}>
            <Clock className="size-3.5" /> {revealed === undefined ? left : "–"}
          </span>
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary transition-all" style={{ width: `${(i / QUIZ_LENGTH) * 100}%` }} />
      </div>

      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {q.image && (
          <div className="relative w-36 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={q.image} alt="" className={cn("aspect-[2/3] w-full object-cover transition duration-500", q.blur && revealed === undefined && "scale-110 blur-md")} />
          </div>
        )}
        <div className="w-full space-y-3">
          <p className="text-lg font-semibold">{q.prompt}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((o) => {
              const isAnswer = o === q.answer;
              const picked = revealed === o;
              return (
                <button
                  key={o}
                  disabled={revealed !== undefined}
                  onClick={() => setRevealed(o)}
                  className={cn(
                    "rounded-xl border px-4 py-3 text-left text-sm font-medium transition",
                    revealed === undefined && "hover:border-primary/60 hover:bg-white/5",
                    revealed !== undefined && isAnswer && "border-emerald-400 bg-emerald-400/15 text-emerald-200",
                    picked && !isAnswer && "border-rose-400 bg-rose-400/15 text-rose-200",
                  )}
                >
                  {o}
                </button>
              );
            })}
          </div>
          {revealed !== undefined && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {revealed === q.answer ? "Correct! " : revealed === null ? "Time's up. " : "Not quite. "}
                {q.fact}
              </p>
              <button onClick={next} className="rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">
                {i + 1 >= QUIZ_LENGTH ? "See your score" : "Next"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
