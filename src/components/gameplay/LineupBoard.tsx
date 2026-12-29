"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ScoreBadge } from "@/components/ratings/ScoreBadge";
import { Lock, Star, ArrowDownToLine, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { setStarterAction, dropMovieAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { LineupView, LineupEntry } from "@/services/lineup.service";
import type { TalentSlotView } from "@/services/talent.service";
import { TalentSlots } from "@/components/gameplay/TalentSlots";

interface Props {
  today?: string; // the guild's date (simulation guilds run on their own calendar)
  guildId: string;
  view: LineupView;
  talent?: TalentSlotView[];
  currentMonth: number;
  pastMonths: number[];
}

export function LineupBoard({ guildId, view, talent = [], currentMonth, pastMonths, today }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  function act(movieId: string, fn: () => Promise<{ error?: string }>) {
    setError(null);
    setBusyId(movieId);
    startTransition(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      setBusyId(null);
    });
  }

  const upcoming = view.months.filter((m) => !pastMonths.includes(m.month));
  const past = view.months.filter((m) => pastMonths.includes(m.month) && m.entries.length > 0);
  const emptyMonths = upcoming.filter((m) => m.entries.length === 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="secondary">
          {view.rosterCount}/{view.rosterLimit} movies
        </Badge>
        <span className="text-muted-foreground">
          Up to {view.maxStarters} starters a month · lineups lock when a movie hits theaters
        </span>
      </div>

      {emptyMonths.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <span className="font-medium">No movies for {emptyMonths.map((m) => m.label).join(", ")}.</span>{" "}
          Those months will score zero.{" "}
          <Link href={`/guilds/${guildId}/vault`} className="underline underline-offset-2">
            Bid on one in the Vault
          </Link>{" "}
          or make a trade.
        </div>
      )}

      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {upcoming.map((m) => (
          <section
            key={m.month}
            className={cn("min-w-0 rounded-xl border p-4", m.month === currentMonth && "ring-1 ring-primary/50")}
          >
            <header className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">
                {m.label}
                {m.month === currentMonth && <span className="ml-2 text-xs font-normal text-primary">This month</span>}
              </h3>
              <span className="text-xs text-muted-foreground">
                {m.starters}/{view.maxStarters} starting
              </span>
            </header>
            {m.entries.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">No movies releasing this month.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {m.entries.map((e) => (
                  <EntryRow today={today}
                    key={e.movie.id}
                    entry={e}
                    busy={pending && busyId === e.movie.id}
                    onToggle={() => act(e.movie.id, () => setStarterAction(guildId, e.movie.id, !e.starting))}
                    onDrop={() => {
                      if (confirm(`Drop ${e.movie.title}? It goes back into the Vault for anyone to bid on.`)) {
                        act(e.movie.id, () => dropMovieAction(guildId, e.movie.id));
                      }
                    }}
                  />
                ))}
              </ul>
            )}
            <TalentSlots guildId={guildId} views={talent.filter((t) => t.month === m.month)} />
          </section>
        ))}
      </div>

      {view.futures.length > 0 && (
        <section className="rounded-xl border border-primary/40 p-4">
          <h3 className="mb-1 font-semibold">Future spot</h3>
          <p className="mb-2 text-xs text-muted-foreground">Next season&apos;s movie, held on your bench. It takes a spot now and joins your roster when the next season starts. If the studio moves it out of next season, it&apos;s gone.</p>
          <ul className="divide-y divide-white/8">
            {view.futures.map((e) => (
              <EntryRow today={today} key={e.movie.id} entry={e} busy={false} onDrop={() => act(e.movie.id, () => dropMovieAction(guildId, e.movie.id))} />
            ))}
          </ul>
        </section>
      )}

      {view.undated.length > 0 && (
        <section className="rounded-xl border p-4">
          <h3 className="mb-1 font-semibold">Not playing this season</h3>
          <p className="mb-2 text-xs text-muted-foreground">No release date, or the studio moved it out of April–December. These can&apos;t score, so think about dropping them.</p>
          <ul className="space-y-2">
            {view.undated.map((e) => (
              <EntryRow today={today} key={e.movie.id} entry={e} busy={false} onDrop={() => act(e.movie.id, () => dropMovieAction(guildId, e.movie.id))} />
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer font-semibold">Earlier months ({past.length})</summary>
          <div className="mt-3 space-y-3">
            {past.map((m) => (
              <div key={m.month}>
                <p className="mb-1 text-sm font-medium">{m.label}</p>
                <ul className="space-y-2">
                  {m.entries.map((e) => (
                    <EntryRow today={today} key={e.movie.id} entry={e} busy={false} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function EntryRow({
  entry,
  busy,
  onToggle,
  onDrop,
  today,
}: {
  entry: LineupEntry;
  today?: string;
  busy: boolean;
  onToggle?: () => void;
  onDrop?: () => void;
}) {
  const { movie, starting, locked, is_starter } = entry;
  const released = !!movie.release_date && movie.release_date <= (today ?? new Date().toISOString().slice(0, 10));
  return (
    <li className={cn("flex items-center gap-3 py-2", !starting && "opacity-70")}>
      <MiniPoster src={movie.poster_url} title={movie.title} />
      <div className="min-w-0 flex-1">
        <Link href={`/movies/${movie.id}`} className="block truncate text-sm font-medium hover:underline">
          {movie.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          {formatRelease(movie.release_date)}
          {starting ? " · Starting" : " · Bench"}
          {is_starter == null && !released && starting && " (auto)"}
          {entry.site_score && (
            <>
              {" · "}
              <ScoreBadge avg={entry.site_score.avg} count={entry.site_score.count} />
            </>
          )}
        </p>
      </div>
      {locked ? (
        <span className="flex items-center gap-1 text-xs text-muted-foreground" title="In theaters — locked until the month is final">
          <Lock className="size-3.5" /> Locked
        </span>
      ) : released ? null : (
        <div className="flex items-center gap-1">
          {onToggle && (
            <Button size="sm" variant={starting ? "outline" : "default"} disabled={busy} onClick={onToggle}>
              {starting ? (
                <>
                  <ArrowDownToLine className="mr-1 size-3.5" /> Bench
                </>
              ) : (
                <>
                  <Star className="mr-1 size-3.5" /> Start
                </>
              )}
            </Button>
          )}
          {onDrop && (
            <Button size="icon" variant="ghost" disabled={busy} onClick={onDrop} aria-label={`Drop ${movie.title}`}>
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
