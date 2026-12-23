"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Swords, Trophy, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { GoatDraft } from "@/components/arcade/GoatDraft";
import { QuizDuel } from "@/components/duel/QuizDuel";
import { useDuel } from "@/components/duel/useDuel";
import { cancelMatchAction, goatMoveAction, readyAction, rematchAction, respondAction } from "@/app/actions/duel";
import { DUEL_GAME_LABEL, quizCorrect, type DuelMatch, type GoatDuelState, type QuizDuelState } from "@/utils/duel";
import { QUIZ_LENGTH } from "@/utils/quiz";

function Avatar({ name, src, className }: { name: string; src: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn("size-12 rounded-full object-cover ring-2 ring-white/10", className)} />
  ) : (
    <span className={cn("flex size-12 items-center justify-center rounded-full bg-muted text-lg font-bold ring-2 ring-white/10", className)}>{name.slice(0, 1).toUpperCase()}</span>
  );
}

/** One live 1v1 match: the invite, the waiting room, the game and the result. */
export function DuelRoom({ initial, meId, posters }: { initial: DuelMatch; meId: string; posters: Record<string, string> }) {
  const router = useRouter();
  const { match, refresh, now, error } = useDuel(initial.id, initial);
  const seat: 0 | 1 = match.players[0].id === meId ? 0 : 1;
  const other = match.players[1 - seat];
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const s = match.state as QuizDuelState | GoatDuelState;

  // Opening an accepted match marks you ready; the game starts once both players are here.
  const readied = useRef(false);
  useEffect(() => {
    if (match.status !== "active" || readied.current || !s?.ready || s.ready[seat]) return;
    readied.current = true;
    void readyAction(match.id).then(refresh);
  }, [match.status, match.id, s, seat, refresh]);

  const act = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (r.error) setMsg(r.error);
      await refresh();
    });

  const goatMove = useCallback(
    (next: Parameters<typeof goatMoveAction>[2]) => {
      void goatMoveAction(match.id, match.version, next).then(async (r) => {
        if (r.error) setMsg(r.error);
        await refresh();
      });
    },
    [match.id, match.version, refresh],
  );

  const vs = (
    <div className="flex items-center justify-center gap-4">
      <div className="flex min-w-0 flex-col items-center gap-1">
        <Avatar name={match.players[seat].name} src={match.players[seat].avatar} />
        <span className="max-w-28 truncate text-sm font-semibold">You</span>
      </div>
      <Swords className="size-6 shrink-0 text-primary" />
      <div className="flex min-w-0 flex-col items-center gap-1">
        <Avatar name={other.name} src={other.avatar} />
        <span className="max-w-28 truncate text-sm font-semibold">{other.name}</span>
      </div>
    </div>
  );

  const panel = (children: React.ReactNode) => (
    <div className="mx-auto max-w-md space-y-5 rounded-2xl border bg-card/40 p-6 text-center">
      {vs}
      {children}
      {msg && <p className="text-sm text-destructive">{msg}</p>}
    </div>
  );

  if (match.status === "pending") {
    return panel(
      seat === 1 ? (
        <>
          <p className="text-lg font-bold">{other.name} challenged you to a {DUEL_GAME_LABEL[match.game]}</p>
          <p className="text-sm text-muted-foreground">You&apos;ll play live, at the same time, on your own screens.</p>
          <div className="flex justify-center gap-2">
            <button disabled={pending} onClick={() => act(() => respondAction(match.id, true))} className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              Accept and play
            </button>
            <button disabled={pending} onClick={() => act(() => respondAction(match.id, false))} className="rounded-full border px-5 py-2 text-sm font-medium disabled:opacity-60">
              Decline
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-lg font-bold">Waiting for {other.name} to accept</p>
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> They got a notification. Keep this page open and the game starts as soon as they join.
          </p>
          <button disabled={pending} onClick={() => act(() => cancelMatchAction(match.id))} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Cancel challenge
          </button>
        </>
      ),
    );
  }

  if (match.status === "declined" || match.status === "cancelled" || match.status === "expired") {
    const text = match.status === "declined" ? `${seat === 0 ? other.name : "You"} passed on this one.` : match.status === "expired" ? "This challenge expired." : "This challenge was called off.";
    return panel(
      <>
        <p className="text-lg font-bold">{text}</p>
        <Link href={match.game === "quiz" ? "/arcade/quiz?mode=practice" : "/arcade/goat"} className="inline-block text-sm text-primary underline underline-offset-4">
          Back to the Arcade
        </Link>
      </>,
    );
  }

  const bothReady = !!s?.ready?.[0] && !!s?.ready?.[1];
  if (match.status === "active" && !bothReady) {
    return panel(
      <>
        <p className="text-lg font-bold">{DUEL_GAME_LABEL[match.game]}</p>
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Waiting for {other.name} to open the match…
        </p>
        <button disabled={pending} onClick={() => act(() => cancelMatchAction(match.id))} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Call it off
        </button>
      </>,
    );
  }

  const result =
    match.status === "done" ? (
      <div className="mx-auto max-w-md space-y-3 rounded-2xl border border-primary/40 bg-primary/5 p-6 text-center">
        <Trophy className="mx-auto size-8 text-primary" />
        <p className="text-2xl font-black">{match.winnerId === null ? "It's a tie!" : match.winnerId === meId ? "You win!" : `${other.name} wins`}</p>
        <p className="text-sm tabular-nums text-muted-foreground">
          You {match.scores[seat]?.toFixed(match.game === "goat" ? 1 : 0)} · {other.name} {match.scores[1 - seat]?.toFixed(match.game === "goat" ? 1 : 0)}
          {match.game === "quiz" && s.kind === "quiz" && (
            <span className="block text-xs">
              {quizCorrect(s.answers[seat])}/{QUIZ_LENGTH} right vs {quizCorrect(s.answers[1 - seat])}/{QUIZ_LENGTH}
            </span>
          )}
        </p>
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await rematchAction(match.id);
              if (r.id) router.push(`/arcade/duel/${r.id}`);
              else if (r.error) setMsg(r.error);
            })
          }
          className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          Rematch
        </button>
        {msg && <p className="text-sm text-destructive">{msg}</p>}
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {match.game === "quiz" ? (
        match.status === "done" ? result : <QuizDuel match={match} seat={seat} posters={posters} now={now} refresh={refresh} />
      ) : (
        <>
          {result}
          {s.kind === "goat" && s.started && (
            <GoatDraft
              posters={posters}
              online={{ state: s, version: match.version, seat, names: [match.players[0].name, match.players[1].name], now, onMove: goatMove }}
            />
          )}
          {msg && match.status !== "done" && <p className="text-center text-sm text-destructive">{msg}</p>}
        </>
      )}
    </div>
  );
}
