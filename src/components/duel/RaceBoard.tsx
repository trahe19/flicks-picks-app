"use client";

import { cn } from "@/lib/utils";

/** The live scoreboard over every race game: you first, then everyone else in seat order. */
export function RaceBoard({ names, seat, scores, notes }: { names: string[]; seat: number; scores: Array<string | number>; notes?: Array<string | null> }) {
  const order = [seat, ...names.map((_, i) => i).filter((i) => i !== seat)];
  return (
    <div className={cn("grid gap-2 sm:gap-3", order.length > 2 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
      {order.map((i) => (
        <div key={i} className={cn("rounded-xl border p-3", i === seat ? "border-primary/50 bg-primary/5" : "bg-card/40")}>
          <p className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">{i === seat ? "You" : names[i]}</p>
          <p className="text-2xl font-black tabular-nums">{scores[i]}</p>
          {notes?.[i] && <p className="truncate text-[11px] text-muted-foreground">{notes[i]}</p>}
        </div>
      ))}
    </div>
  );
}

/** "Starts in 3", centered. */
export function RaceCountdown({ secs, label }: { secs: number; label: string }) {
  return (
    <div className="rounded-2xl border bg-card/40 p-10 text-center">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-6xl font-black tabular-nums text-primary">{Math.max(1, secs)}</p>
    </div>
  );
}
