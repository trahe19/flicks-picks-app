"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shareResult } from "./MovieGuessBox";
import { recordDailyGameAction } from "@/app/actions/daily-games";
import { HILO_LABEL, byId, hiloChain, hiloShow, hiloValue } from "@/utils/daily-games";
import { dayKey, recordDailyPlay } from "@/utils/streak";
import { cn } from "@/lib/utils";

interface Saved { day: string; streak: number; over: boolean }
const KEY = (day: string) => `hilo:${day}`;

export function HiloGame({ posters, practice }: { posters: Record<string, string>; practice: boolean }) {
  const [day] = useState(() => dayKey());
  const [seed, setSeed] = useState(() => (practice ? Math.random().toString(36).slice(2) : day));
  const chain = useMemo(() => hiloChain(seed), [seed]);
  const [round, setRound] = useState(0);
  const [over, setOver] = useState(false);
  const [reveal, setReveal] = useState<null | "right" | "wrong">(null);
  const [shared, setShared] = useState<string | null>(null);

  useEffect(() => {
    if (practice) return;
    /* eslint-disable react-hooks/set-state-in-effect -- this device's saved game, read after mount */
    try {
      const s = JSON.parse(localStorage.getItem(KEY(day)) ?? "null") as Saved | null;
      if (s) {
        setRound(s.streak);
        setOver(s.over);
      }
    } catch {}
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [day, practice]);

  const save = (streak: number, done: boolean) => {
    if (practice) return;
    try {
      localStorage.setItem(KEY(day), JSON.stringify({ day, streak, over: done } satisfies Saved));
    } catch {}
    if (done) {
      recordDailyPlay();
      void recordDailyGameAction("hilo_daily", day, streak);
    }
  };

  const step = chain[Math.min(round, chain.length - 1)];
  const a = byId.get(step.a)!;
  const b = byId.get(step.b)!;
  const label = HILO_LABEL[step.metric];
  const finishedChain = round >= chain.length;

  const guess = (higher: boolean) => {
    if (reveal || over) return;
    const right = higher === hiloValue(b, step.metric) > hiloValue(a, step.metric);
    setReveal(right ? "right" : "wrong");
    window.setTimeout(() => {
      setReveal(null);
      if (right) {
        const n = round + 1;
        setRound(n);
        save(n, n >= chain.length);
        if (n >= chain.length) setOver(true);
      } else {
        setOver(true);
        save(round, true);
      }
    }, 1300);
  };

  const again = () => {
    setSeed(Math.random().toString(36).slice(2));
    setRound(0);
    setOver(false);
  };

  if (over || finishedChain) {
    const text = `FlicksPicks Higher or Lower ${day}: a streak of ${round}`;
    return (
      <div className="space-y-4 rounded-2xl border p-6 text-center">
        <p className="text-sm text-muted-foreground">{practice ? "Practice streak" : "Today's streak"}</p>
        <p className="font-[family-name:var(--font-display)] text-6xl font-semibold text-primary">{round}</p>
        <p className="text-sm text-muted-foreground">
          {round === 0 ? "Tough first one." : round < 5 ? "A start. Tomorrow's a new chain." : round < 10 ? "Solid run." : "That's a serious movie brain."}
        </p>
        <div className="flex justify-center gap-2">
          {practice ? (
            <Button onClick={again}><RotateCcw className="size-4" /> Play again</Button>
          ) : (
            <Button variant="outline" onClick={async () => setShared(await shareResult(text))}>
              <Share2 className="size-4" /> {shared === "copied" ? "Copied" : "Share"}
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label.name}</span>
        <span className="font-semibold tabular-nums">Streak {round}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card posters={posters} id={a.id} title={a.title} year={a.year} value={hiloShow(a, step.metric)} />
        <div className="relative">
          <Card posters={posters} id={b.id} title={b.title} year={b.year} value={hiloShow(b, step.metric)} hidden={!reveal} />
          {reveal && (
            <span className={cn("absolute right-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold", reveal === "right" ? "bg-primary text-primary-foreground" : "bg-black/80 text-white")}>
              {reveal === "right" ? "Right" : "Wrong"}
            </span>
          )}
        </div>
      </div>
      <p className="text-center text-sm">
        Did <span className="font-semibold">{b.title}</span> have {step.metric === "box" ? "more or less" : "a higher or lower score"} than {a.title}?
      </p>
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

function Card({ posters, id, title, year, value, hidden }: { posters: Record<string, string>; id: string; title: string; year: number; value?: string; hidden?: boolean }) {
  return (
    <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-card">
      {posters[id] && <Image src={posters[id]} alt="" fill sizes="(max-width: 640px) 50vw, 300px" className="object-cover" />}
      <div className="absolute inset-x-0 bottom-0 space-y-1 bg-gradient-to-t from-black via-black/80 to-transparent p-3 pt-12 text-white">
        <p className="line-clamp-2 font-[family-name:var(--font-display)] text-lg font-semibold leading-tight">{title}</p>
        <p className="text-xs text-white/70">{year}</p>
        <p className={cn("text-2xl font-semibold tabular-nums", hidden && "text-white/40")}>{hidden ? "?" : value}</p>
      </div>
    </div>
  );
}
