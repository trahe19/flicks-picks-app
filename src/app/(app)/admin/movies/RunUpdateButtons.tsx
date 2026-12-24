"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { runUpdateNowAction, confirmUsReleasesAction, recomputePointsAction, loadYearStatsAction, importCareersAction, loadCareerStatsAction } from "./actions";
import type { DailyJobResult } from "@/services/jobs.service";

export function RunUpdateButtons() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<DailyJobResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usMsg, setUsMsg] = useState<string | null>(null);

  /** Past years newest-first, a batch at a time, until done or the data sources push back. */
  function loadPastStats() {
    setError(null);
    start(async () => {
      const thisYear = new Date().getUTCFullYear();
      let total = 0;
      for (let y = thisYear; y >= 1980; y--) {
        for (let i = 0; i < 100; i++) {
          const r = await loadYearStatsAction(y);
          if (r.error) return setError(`${y}: ${r.error} (stopped; run again later to continue)`);
          total += r.loaded ?? 0;
          setUsMsg(`Scoring stats: ${total} movies loaded, now on ${y} (${r.remaining ?? 0} left this year)…`);
          if (!r.remaining || !r.loaded) break;
        }
      }
      setUsMsg(`Scoring stats loaded for ${total} movies, back to 1980.`);
    });
  }

  /** Every actor's and director's filmography, then their movies' stats, until done or the daily limit. */
  function loadCareers() {
    setError(null);
    start(async () => {
      let people = 0;
      for (let i = 0; i < 300; i++) {
        const r = await importCareersAction();
        if (r.error) return setError(`Careers: ${r.error}`);
        people += r.checked ?? 0;
        setUsMsg(`Filmographies loaded for ${people} people (${r.remaining ?? 0} to go)…`);
        if (!r.remaining || !r.checked) break;
      }
      let movies = 0;
      for (let i = 0; i < 400; i++) {
        const r = await loadCareerStatsAction();
        if (r.error) return setError(`Career stats: ${r.error} (${movies} loaded; the daily job continues tomorrow)`);
        movies += r.loaded ?? 0;
        setUsMsg(`Filmographies done. Career movie stats: ${movies} loaded (${r.remaining ?? 0} left in this batch of careers)…`);
        if (!r.remaining || !r.loaded) break;
      }
      setUsMsg(`Careers loaded: ${people} filmographies, ${movies} movies' stats.`);
    });
  }

  function recompute() {
    setError(null);
    start(async () => {
      const r = await recomputePointsAction();
      if (r.error) setError(r.error);
      else setUsMsg(`FlicksPoints saved for ${r.done} movies.`);
    });
  }

  function confirmUs() {
    setError(null);
    start(async () => {
      let total = 0;
      for (let i = 0; i < 20; i++) {
        const r = await confirmUsReleasesAction();
        if (r.error && !r.checked) return setError(r.error);
        total += r.checked ?? 0;
        setUsMsg(`Checked ${total} upcoming movies${r.remaining ? `, ${r.remaining} to go…` : ". All confirmed."}`);
        if (!r.remaining || !r.checked) break;
      }
    });
  }

  function run(forceCatalog: boolean) {
    setError(null);
    setResult(null);
    start(async () => {
      const res = await runUpdateNowAction(forceCatalog);
      if (res.error) setError(res.error);
      else setResult(res.result ?? null);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => run(true)} disabled={pending}>
          {pending ? "Working… (up to a few minutes)" : "Load / refresh movie catalog"}
        </Button>
        <Button variant="outline" onClick={() => run(false)} disabled={pending}>
          Update stats & scores now
        </Button>
        <Button variant="outline" onClick={confirmUs} disabled={pending}>
          Confirm US releases
        </Button>
        <Button variant="outline" onClick={recompute} disabled={pending}>
          Recompute FlicksPoints
        </Button>
        <Button variant="outline" onClick={loadPastStats} disabled={pending}>
          Load scoring stats for past years
        </Button>
        <Button variant="outline" onClick={loadCareers} disabled={pending}>
          Load actor & director careers
        </Button>
      </div>
      {usMsg && <p className="text-sm text-muted-foreground">{usMsg}</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {result && (
        <div className="rounded-lg border p-4 text-sm space-y-1">
          {result.catalog && (
            <p>
              Catalog: {result.catalog.upserted} movies saved ({result.catalog.detailsFilled} enriched)
            </p>
          )}
          <p>Stats refreshed: {result.statsRefreshed} · Snapshots: {result.snapshotsCreated}</p>
          <p>
            Lineups locked: {result.lineupsFrozen} · 28-day stats saved: {result.windowsCaptured} · Trades done:{" "}
            {result.tradesExecuted}
            {result.vaultBids && ` · Vault bids won: ${result.vaultBids.awarded}`}
          </p>
          {result.live.length > 0 && (
            <p>Live scores: {result.live.map((l) => `${l.month}/${l.season} (${l.scored})`).join(", ")}</p>
          )}
          {result.finalized.length > 0 && (
            <p>Finalized: {result.finalized.map((f) => `${f.month}/${f.season} (${f.scored})`).join(", ")}</p>
          )}
          {result.errors.length > 0 && (
            <details className="text-destructive">
              <summary>{result.errors.length} warnings</summary>
              <ul className="mt-1 list-disc pl-5">
                {result.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
