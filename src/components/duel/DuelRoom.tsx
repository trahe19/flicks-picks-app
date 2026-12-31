"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Swords, Trophy, Loader2, Check, X, BellRing } from "lucide-react";
import { cn } from "@/lib/utils";
import { GoatDraft } from "@/components/arcade/GoatDraft";
import { QuizDuel } from "@/components/duel/QuizDuel";
import { useDuel } from "@/components/duel/useDuel";
import { cancelMatchAction, goatMoveAction, nudgeAction, readyAction, rematchAction, respondAction, startMatchAction } from "@/app/actions/duel";
import { DUEL_GAME_HREF, DUEL_GAME_LABEL, quizCorrect, quizPoints, type DuelMatch, type DuelState, type QuizDuelState } from "@/utils/duel";
import { FramesDuel } from "@/components/duel/FramesDuel";
import { GridDuel } from "@/components/duel/GridDuel";
import { HiloDuel } from "@/components/duel/HiloDuel";
import { QUIZ_LENGTH, buildQuiz } from "@/utils/quiz";
import { ProfileLink } from "@/components/profile/ProfileLink";
import { MatchChat } from "@/components/duel/MatchChat";

function Avatar({ name, src, className }: { name: string; src: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn("size-12 rounded-full object-cover ring-2 ring-white/10", className)} />
  ) : (
    <span className={cn("flex size-12 items-center justify-center rounded-full bg-muted text-lg font-bold ring-2 ring-white/10", className)}>{name.slice(0, 1).toUpperCase()}</span>
  );
}

/** One live match (2 to 4 players): the lobby, the game and the final standings. */
export function DuelRoom({ initial, meId, posters, options = [] }: { initial: DuelMatch; meId: string; posters: Record<string, string>; options?: Array<[string, string]> }) {
  const router = useRouter();
  const { match, refresh, now, error } = useDuel(initial.id, initial);
  const seat = match.players.findIndex((p) => p.id === meId);
  const isHost = match.hostId === meId;
  const invitedMe = match.invited.some((p) => p.id === meId);
  const host = match.players[0];
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const s = match.state as Exclude<DuelState, Record<string, never>>;
  const label = DUEL_GAME_LABEL[match.game];
  const digits = match.game === "goat" ? 1 : 0;

  // Older 1v1 matches start once both screens are open.
  const readied = useRef(false);
  useEffect(() => {
    if (match.status !== "active" || seat < 0 || readied.current || !s?.ready || s.ready[seat]) return;
    readied.current = true;
    void readyAction(match.id).then(refresh);
  }, [match.status, match.id, s, seat, refresh]);

  const act = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setMsg(null);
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

  const nameOf = (i: number) => (i === seat ? "You" : match.players[i]?.name ?? "Critic");

  const seatRow = (p: { id: string; name: string; avatar: string | null }, state: "in" | "waiting" | "out", i: number) => (
    <li key={p.id} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left", state === "in" ? "border-white/10 bg-white/[0.03]" : "border-dashed border-white/10", state === "out" && "opacity-50")}>
      <ProfileLink id={p.id} className="shrink-0 hover:no-underline">
        <Avatar name={p.name} src={p.avatar} className="size-9 text-sm" />
      </ProfileLink>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
        <ProfileLink id={p.id}>{p.id === meId ? "You" : p.name}</ProfileLink>
        {i === 0 && <span className="ml-2 text-[11px] font-medium uppercase tracking-wider text-primary">Host</span>}
      </span>
      {state === "in" ? (
        <span className="flex items-center gap-1 text-xs font-medium text-emerald-400"><Check className="size-3.5" /> In</span>
      ) : state === "waiting" ? (
        seat >= 0 && !match.nudged.includes(p.id) ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => act(() => nudgeAction(match.id, p.id))}
            className="flex items-center gap-1 rounded-full border border-primary/50 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
          >
            <BellRing className="size-3.5" /> Nudge
          </button>
        ) : (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> {match.nudged.includes(p.id) ? "Nudged" : "Invited"}
          </span>
        )
      ) : (
        <span className="text-xs text-muted-foreground">Passed</span>
      )}
    </li>
  );

  // Chat for everyone in the match (and anyone still deciding on the invite), before, during and after.
  const canChat = (seat >= 0 || invitedMe) && (match.status === "pending" || match.status === "active" || match.status === "done");
  const names = Object.fromEntries([...match.players, ...match.invited, ...match.declined].map((p) => [p.id, p.name]));
  const chat = canChat ? <MatchChat matchId={match.id} meId={meId} names={names} /> : null;

  const panel = (children: React.ReactNode) => (
    <div className="mx-auto max-w-md space-y-5 rounded-2xl border bg-card/40 p-6 text-center">
      {children}
      {msg && <p className="text-sm text-destructive">{msg}</p>}
      {chat}
    </div>
  );

  if (match.status === "pending") {
    const joined = match.players.length;
    return panel(
      <>
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Lobby</p>
          <p className="text-xl font-black">{label}</p>
          <p className="text-sm text-muted-foreground">
            {invitedMe ? `${host.name} invited you. Join, and the game starts when they press Start.` : isHost ? "Start whenever everyone you want is in. Anyone who hasn't joined sits this one out." : `You're in. ${host.name} starts the game.`}
          </p>
        </div>
        <ul className="space-y-2">
          {match.players.map((p, i) => seatRow(p, "in", i))}
          {match.invited.map((p) => seatRow(p, "waiting", -1))}
          {match.declined.map((p) => seatRow(p, "out", -1))}
        </ul>
        {invitedMe ? (
          <div className="flex justify-center gap-2">
            <button disabled={pending} onClick={() => act(() => respondAction(match.id, true))} className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              Join
            </button>
            <button disabled={pending} onClick={() => act(() => respondAction(match.id, false))} className="rounded-full border px-5 py-2 text-sm font-medium disabled:opacity-60">
              Pass
            </button>
          </div>
        ) : isHost ? (
          <div className="space-y-3">
            <button
              disabled={pending || joined < 2}
              onClick={() => act(() => startMatchAction(match.id))}
              className="w-full rounded-full bg-primary py-3 text-base font-bold text-primary-foreground transition disabled:opacity-40"
            >
              {joined < 2 ? "Waiting for someone to join…" : `Start with ${joined} players`}
            </button>
            <button disabled={pending} onClick={() => act(() => cancelMatchAction(match.id))} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Call it off
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Waiting for {host.name} to start…
            </p>
            <button disabled={pending} onClick={() => act(() => cancelMatchAction(match.id))} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Leave
            </button>
          </div>
        )}
      </>,
    );
  }

  if (match.status === "declined" || match.status === "cancelled" || match.status === "expired" || seat < 0) {
    const text =
      seat < 0 && (match.status === "active" || match.status === "done")
        ? "This match started without you."
        : match.status === "declined"
          ? "Nobody could make this one."
          : match.status === "expired"
            ? "This invite expired."
            : "This match was called off.";
    return panel(
      <>
        <Swords className="mx-auto size-7 text-primary" />
        <p className="text-lg font-bold">{text}</p>
        <Link href={DUEL_GAME_HREF[match.game]} className="inline-block text-sm text-primary underline underline-offset-4">
          Back to the Arcade
        </Link>
      </>,
    );
  }

  const allReady = !!s?.ready?.length && s.ready.every(Boolean);
  if (match.status === "active" && !allReady) {
    return panel(
      <>
        <p className="text-lg font-bold">{label}</p>
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Waiting for everyone to open the match…
        </p>
      </>,
    );
  }

  const standings =
    match.status === "done"
      ? match.players
          .map((p, i) => ({ i, p, score: match.scores[i] ?? 0, right: s.kind === "quiz" ? quizCorrect(s.answers[i] ?? []) : null }))
          .sort((a, b) => b.score - a.score)
          .map((x, _n, all) => ({ ...x, rank: all.findIndex((y) => y.score === x.score) + 1 }))
      : [];
  const top = standings[0]?.score;
  const winners = standings.filter((x) => x.score === top);
  const headline = !standings.length
    ? ""
    : winners.length > 1
      ? winners.some((w) => w.i === seat)
        ? "You tied for the win!"
        : "It's a tie at the top"
      : winners[0].i === seat
        ? "You win!"
        : `${winners[0].p.name} wins`;
  const result =
    match.status === "done" ? (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-primary/40 bg-primary/5 p-6 text-center">
        <Trophy className="mx-auto size-8 text-primary" />
        <p className="text-2xl font-black">{headline}</p>
        <ol className="space-y-2 text-left">
          {standings.map((x) => {
            return (
              <li key={x.p.id} className={cn("flex items-center gap-3 rounded-xl px-3 py-2", x.i === seat ? "bg-primary/15 ring-1 ring-primary/40" : "bg-black/20")}>
                <span className="w-5 text-center text-sm font-black tabular-nums text-muted-foreground">{x.rank}</span>
                <ProfileLink id={x.p.id} className="shrink-0 hover:no-underline">
                  <Avatar name={x.p.name} src={x.p.avatar} className="size-8 text-sm" />
                </ProfileLink>
                <ProfileLink id={x.p.id} className="flex-1 truncate text-sm font-semibold">{nameOf(x.i)}</ProfileLink>
                {x.right !== null && <span className="text-xs tabular-nums text-muted-foreground">{x.right}/{QUIZ_LENGTH}</span>}
                <span className="font-black tabular-nums">{x.score.toFixed(digits)}</span>
              </li>
            );
          })}
        </ol>
        {s.kind === "frames" && (
          <ol className="space-y-1 text-left text-sm">
            {s.revealed.map((m, n) => (
              <li key={n} className="flex gap-2 rounded-lg bg-black/20 px-3 py-1.5">
                <span className="tabular-nums text-muted-foreground">{n + 1}.</span>
                <span className="truncate font-medium">{m?.label ?? "…"}</span>
              </li>
            ))}
          </ol>
        )}
        {match.game === "quiz" && s.kind === "quiz" && <QuizReview seed={match.seed} posters={posters} answers={s.answers} names={match.players.map((_, i) => nameOf(i))} />}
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
          Rematch everyone
        </button>
        {msg && <p className="text-sm text-destructive">{msg}</p>}
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {match.status === "done" && match.game !== "goat" ? (
        result
      ) : match.game === "quiz" ? (
        <QuizDuel match={match} seat={seat} posters={posters} now={now} refresh={refresh} />
      ) : s.kind === "frames" ? (
        <FramesDuel match={match} seat={seat} now={now} refresh={refresh} options={options} />
      ) : s.kind === "hilo" ? (
        <HiloDuel match={match} seat={seat} now={now} refresh={refresh} />
      ) : s.kind === "grid" ? (
        <GridDuel match={match} seat={seat} now={now} refresh={refresh} options={options} />
      ) : (
        <>
          {result}
          {s.kind === "goat" && s.started && (
            <GoatDraft posters={posters} online={{ state: s, version: match.version, seat, names: match.players.map((p) => p.name), now, onMove: goatMove }} />
          )}
          {msg && match.status !== "done" && <p className="text-center text-sm text-destructive">{msg}</p>}
        </>
      )}
      {chat}
    </div>
  );
}

/** Every question after a Quiz Duel: the right answer, and what each player picked. */
function QuizReview({ seed, posters, answers, names }: { seed: string; posters: Record<string, string>; answers: QuizDuelState["answers"]; names: string[] }) {
  const questions = useMemo(() => buildQuiz(`duel-${seed}`, posters), [seed, posters]);
  return (
    <details className="group rounded-xl bg-black/20 text-left" open>
      <summary className="cursor-pointer list-none px-3 py-2 text-sm font-semibold">
        Questions and answers <span className="text-xs font-normal text-muted-foreground group-open:hidden">(tap to show)</span>
      </summary>
      <ol className="space-y-3 px-3 pb-3">
        {questions.map((q, n) => (
          <li key={n} className="space-y-1 border-t border-white/5 pt-2 text-sm">
            <p className="text-muted-foreground">
              {n + 1}. {q.prompt}
            </p>
            <p className="font-semibold text-emerald-300">{q.answer}</p>
            <ul className="space-y-0.5 text-xs">
              {answers.map((list, i) => {
                const x = list[n];
                return (
                  <li key={i} className="flex items-center gap-1.5">
                    {x?.ok ? <Check className="size-3.5 text-emerald-400" /> : <X className="size-3.5 text-rose-400" />}
                    <span className="font-medium">{names[i]}:</span>
                    <span className="truncate text-muted-foreground">{x?.a ?? "No answer"}</span>
                    <span className="ml-auto tabular-nums">+{quizPoints(x)}</span>
                  </li>
                );
              })}
            </ul>
            {q.fact && <p className="text-[11px] text-muted-foreground">{q.fact}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}
