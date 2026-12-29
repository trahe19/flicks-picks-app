"use client";

import { ShareToLobby } from "@/components/arcade/ShareToLobby";
import { useState, useTransition } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ballotPickAction } from "@/app/(marketing)/arcade/oscars/actions";
import type { BallotCategory } from "@/services/ballots.service";
import { Trophy } from "lucide-react";

const TIER_LABEL = { picture: "3 pts", major: "2 pts", craft: "1 pt" } as const;

export function OscarBallot({ season, categories, locked, signedIn }: { season: number; categories: BallotCategory[]; locked: boolean; signedIn: boolean }) {
  const [picks, setPicks] = useState<Record<string, string | null>>(Object.fromEntries(categories.map((c) => [c.name, c.myPick])));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const choose = (cat: string, id: string) => {
    if (locked || !signedIn) return;
    const prev = picks[cat];
    setPicks({ ...picks, [cat]: id });
    start(async () => {
      const r = await ballotPickAction(season, cat, id);
      if (r.error) {
        setError(r.error);
        setPicks((p) => ({ ...p, [cat]: prev }));
      }
    });
  };
  const done = Object.values(picks).filter(Boolean).length;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {signedIn ? `${done} of ${categories.length} picked${pending ? " · saving…" : ""}` : <Link href="/login" className="text-primary hover:underline">Sign in to fill out a ballot</Link>}
      </p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {signedIn && done > 0 && (
        <div className="flex justify-center">
          <ShareToLobby game="oscar_ballot" roundKey={String(season)} />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {categories.map((c) => (
          <section key={c.name} className="rounded-xl border p-3">
            <p className="mb-2 flex justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {c.name} <span>{TIER_LABEL[c.tier]}</span>
            </p>
            <ul className="space-y-1">
              {c.nominees.map((n) => {
                const mine = picks[c.name] === n.id;
                return (
                  <li key={n.id}>
                    <button
                      disabled={locked || !signedIn}
                      onClick={() => choose(c.name, n.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                        mine ? "bg-primary/15 ring-1 ring-primary" : "hover:bg-accent",
                        c.decided && n.won && "font-semibold text-primary",
                        c.decided && mine && !n.won && "opacity-60 line-through"
                      )}
                    >
                      <span className="truncate">{n.label}</span>
                      {c.decided && n.won && <Trophy className="size-3.5 text-primary" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
