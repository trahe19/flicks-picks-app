"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { predictAction } from "@/app/(marketing)/arcade/box-office/actions";
import type { UpcomingOpening } from "@/services/predictions.service";

/** Enter or change your opening-weekend calls (in millions). */
export function BoxOfficeCall({ movies, signedIn }: { movies: UpcomingOpening[]; signedIn: boolean }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {movies.map((m) => (
        <CallRow key={m.id} m={m} signedIn={signedIn} />
      ))}
      {movies.length === 0 && <li className="text-sm text-muted-foreground">No openings to call in the next four weeks.</li>}
    </ul>
  );
}

function CallRow({ m, signedIn }: { m: UpcomingOpening; signedIn: boolean }) {
  const [value, setValue] = useState(m.myCall ? String(Math.round(m.myCall / 1e5) / 10) : "");
  const [saved, setSaved] = useState<number | null>(m.myCall);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = () => {
    setError(null);
    const usd = Number(value) * 1e6;
    start(async () => {
      const r = await predictAction(m.id, usd);
      if (r.error) setError(r.error);
      else setSaved(usd);
    });
  };
  return (
    <li className="flex items-center gap-3 rounded-xl border p-2">
      <MiniPoster src={m.poster_url} title={m.title} className="h-16 w-11 shrink-0" />
      <div className="min-w-0 flex-1">
        <Link href={`/movies/${m.id}`} className="block truncate text-sm font-semibold hover:text-primary">
          {m.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          Opens {formatRelease(m.release_date)} · {m.calls} call{m.calls === 1 ? "" : "s"}
        </p>
        {signedIn ? (
          <div className="mt-1 flex items-center gap-1.5">
            <span className="text-sm text-muted-foreground">$</span>
            <Input
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="e.g. 42.5"
              className="h-8 w-24"
              aria-label={`Opening weekend for ${m.title}, in millions`}
            />
            <span className="text-sm text-muted-foreground">M</span>
            <Button size="sm" variant={saved ? "outline" : "default"} disabled={pending || !value} onClick={save}>
              {saved && Number(value) * 1e6 === saved ? "Saved" : saved ? "Update" : "Call it"}
            </Button>
          </div>
        ) : (
          <Link href="/login" className="mt-1 inline-block text-xs text-primary hover:underline">
            Sign in to make a call
          </Link>
        )}
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    </li>
  );
}
