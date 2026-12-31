"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RaceBoard, RaceCountdown } from "@/components/duel/RaceBoard";
import { hiloDuelAction, raceTimeoutAction } from "@/app/actions/duel";
import { HILO_LABEL } from "@/utils/daily-games";
import type { DuelMatch, HiloDuelMovie, HiloDuelState } from "@/utils/duel";

const show = (m: HiloDuelMovie, metric: "box" | "critics") => (metric === "box" ? (m.adj >= 1000 ? `$${(m.adj / 1000).toFixed(2)}B` : `$${m.adj}M`) : `${m.rt}%`);

/** Higher or Lower race: the same chain on every screen, at your own pace. One miss ends your run. */
export function HiloDuel({ match, seat, now, refresh }: { match: DuelMatch; seat: number; now: () => number; refresh: () => Promise<void> }) {
  const s = match.state as HiloDuelState;
  const [t, setT] = useState(() => now());
  // The reveal belongs to one step: if the next pair arrives early (a server update), it stays hidden.
  const [revealed, setRevealed] = useState<{ step: number; result: "right" | "wrong" } | null>(null);
  const [local, setLocal] = useState<{ step: number; out: boolean } | null>(null);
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

  // Your own progress moves the moment you answer; the server's copy catches up.
  const step = Math.max(s.streak[seat], local?.step ?? 0);
  const out = s.out[seat] || !!local?.out;
  const board = <RaceBoard names={names} seat={seat} scores={s.streak.map((x, i) => (i === seat ? step : x))} notes={s.out.map((o, i) => (o || (i === seat && out) ? "Out" : "Still going"))} />;

  if (t < s.startAt) return <div className="space-y-4">{board}<RaceCountdown secs={Math.ceil((s.startAt - t) / 1000)} label="Starts in" /></div>;

  if (out || step >= s.steps.length) {
    const still = s.out.map((o, i) => (!o && i !== seat ? names[i] : null)).filter(Boolean);
    return (
      <div className="space-y-4">
        {board}
        <div className="space-y-2 rounded-2xl border p-6 text-center">
          <p className="text-sm text-muted-foreground">Your run</p>
          <p className="font-[family-name:var(--font-display)] text-6xl font-semibold text-primary">{step}</p>
          <p className="text-sm text-muted-foreground">{still.length ? `Waiting on ${still.join(", ")} (${left}s left)…` : "Tallying…"}</p>
        </div>
      </div>
    );
  }

  const cur = s.steps[step];
  const a = s.movies[cur.a];
  const b = s.movies[cur.b];
  const label = HILO_LABEL[cur.metric];
  const reveal = revealed && revealed.step === step ? revealed.result : null;
  const guess = (higher: boolean) => {
    if (reveal) return;
    const right = higher === (cur.metric === "box" ? b.adj > a.adj : b.rt > a.rt);
    setRevealed({ step, result: right ? "right" : "wrong" });
    void hiloDuelAction(match.id, step, higher);
    window.setTimeout(() => {
      setRevealed(null);
      setLocal({ step: right ? step + 1 : step, out: !right });
      void refresh();
    }, 900);
  };

  return (
    <div className="space-y-4">
      {board}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label.name}</span>
        <span className={cn("flex items-center gap-1 tabular-nums", left <= 10 ? "text-rose-400" : "text-muted-foreground")}>
          <Clock className="size-3.5" /> {left}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card m={a} value={show(a, cur.metric)} />
        <div className="relative">
          <Card m={b} value={show(b, cur.metric)} hidden={!reveal} />
          {reveal && (
            <span className={cn("absolute right-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold", reveal === "right" ? "bg-primary text-primary-foreground" : "bg-black/80 text-white")}>
              {reveal === "right" ? "Right" : "Wrong"}
            </span>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button size="lg" variant="outline" disabled={!!reveal} onClick={() => guess(true)}>
          <ArrowUp className="size-4" /> {label.more}
        </Button>
        <Button size="lg" variant="outline" disabled={!!reveal} onClick={() => guess(false)}>
          <ArrowDown className="size-4" /> {label.less}
        </Button>
      </div>
    </div>
  );
}

function Card({ m, value, hidden }: { m: HiloDuelMovie; value: string; hidden?: boolean }) {
  return (
    <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-card">
      {m.poster && <Image src={m.poster} alt="" fill sizes="(max-width: 640px) 50vw, 300px" className="object-cover" />}
      <div className="absolute inset-x-0 bottom-0 space-y-1 bg-gradient-to-t from-black via-black/80 to-transparent p-3 pt-12 text-white">
        <p className="line-clamp-2 font-[family-name:var(--font-display)] text-lg font-semibold leading-tight">{m.title}</p>
        <p className="text-xs text-white/70">{m.year}</p>
        <p className={cn("text-2xl num tabular-nums", hidden && "text-white/40")}>{hidden ? "?" : value}</p>
      </div>
    </div>
  );
}
