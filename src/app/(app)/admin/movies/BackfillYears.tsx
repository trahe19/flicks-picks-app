"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { backfillYearAction } from "./actions";

/** Load every past year into the movie catalog, one year at a time. */
export function BackfillYears({ counts }: { counts: Record<number, number> }) {
  const years = Object.keys(counts).map(Number).sort((a, b) => b - a);
  const missing = years.filter((y) => counts[y] < 10);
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
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => run(missing)} disabled={pending || missing.length === 0}>
          {pending ? "Loading years…" : missing.length ? `Load the ${missing.length} empty years` : "Every year is loaded"}
        </Button>
        <Button variant="outline" onClick={() => run(years)} disabled={pending}>
          Reload every year
        </Button>
      </div>
      <ul className="grid max-h-96 gap-1 overflow-y-auto text-sm sm:grid-cols-3">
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
