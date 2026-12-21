"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { backfillYearAction } from "./actions";

/** Load every past year into the movie catalog, one year at a time. */
export function BackfillYears({ counts }: { counts: Record<number, number> }) {
  const years = Object.keys(counts).map(Number).sort((a, b) => b - a);
  const [done, setDone] = useState<Record<number, string>>({});
  const [pending, start] = useTransition();
  const run = (list: number[]) =>
    start(async () => {
      for (const y of list) {
        setDone((d) => ({ ...d, [y]: "Loading…" }));
        const r = await backfillYearAction(y);
        setDone((d) => ({ ...d, [y]: r.error ? `Error: ${r.error}` : `Saved ${r.saved}` }));
      }
    });
  return (
    <div className="space-y-3">
      <Button onClick={() => run(years)} disabled={pending}>
        {pending ? "Loading years…" : `Load every year (${years[years.length - 1]}–${years[0]})`}
      </Button>
      <ul className="grid gap-1 text-sm sm:grid-cols-3">
        {years.map((y) => (
          <li key={y} className="flex items-center justify-between rounded bg-muted/30 px-2 py-1">
            <span>
              {y}: {counts[y]} movies
            </span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {done[y]}
              <button disabled={pending} onClick={() => run([y])} className="text-primary hover:underline disabled:opacity-50">
                Load
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
