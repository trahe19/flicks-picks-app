"use client";

import { cn } from "@/lib/utils";
import { MONTH_SHORT, monthColor, releaseMonth } from "@/utils/month-colors";
import type { RosterPick } from "./MonthRoster";

const MONTH_LONG = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * A team as slots, like a fantasy roster by position: a tally of starters, bench and talent; one
 * starter slot per season month; the bench; then the actor and director spots. Filled slots show the poster; open ones are dashed and say so.
 * `compact` is the small version for the side of the draft room.
 */
export function TeamSlots({
  picks,
  months,
  totalRounds,
  talentSlots,
  heading,
  teamPicker,
  compact = false,
  onOpen,
}: {
  picks: RosterPick[];
  months: number[];
  totalRounds: number;
  talentSlots?: { actor: number; director: number };
  heading?: string;
  teamPicker?: React.ReactNode;
  compact?: boolean;
  onOpen?: (id: string) => void;
}) {
  const movies = picks.filter((p) => !p.role);
  const byMonth = new Map<number, RosterPick[]>();
  const outside: RosterPick[] = [];
  for (const p of movies) {
    const m = releaseMonth(p.release_date);
    if (m && months.includes(m)) byMonth.set(m, [...(byMonth.get(m) ?? []), p]);
    else outside.push(p);
  }
  const open = months.filter((m) => !byMonth.has(m));
  const actorSlots = talentSlots?.actor ?? 0;
  const directorSlots = talentSlots?.director ?? 0;
  const movieSlots = Math.max(0, totalRounds - actorSlots - directorSlots);
  // Each month's Movie 1 fills its starter slot. Backlot reserves hold the rest: a second movie in a month (a stack) or one outside the season.
  const benchSlots = Math.max(0, movieSlots - months.length);
  const bench = [...[...byMonth.values()].flatMap((l) => l.slice(1)), ...outside];
  const startersFilled = months.length - open.length;
  const talent = { actor: picks.filter((p) => p.role === "actor"), director: picks.filter((p) => p.role === "director") };
  const tally: Array<{ label: string; have: number; of: number }> = [
    { label: "Starters", have: startersFilled, of: months.length },
    ...(benchSlots ? [{ label: "Reserves", have: Math.min(bench.length, benchSlots), of: benchSlots }] : []),
    ...(actorSlots ? [{ label: "Actors", have: talent.actor.length, of: actorSlots }] : []),
    ...(directorSlots ? [{ label: "Directors", have: talent.director.length, of: directorSlots }] : []),
  ];

  return (
    <section className={cn("space-y-4", !compact && "fp-card p-4 sm:p-5")}>
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          {heading && <h2 className={cn("font-semibold", compact ? "eyebrow text-muted-foreground" : "text-lg")}>{heading}</h2>}
          <p className={cn("text-muted-foreground", compact ? "text-xs" : "text-sm")}>
            <span className="num text-base text-foreground">{picks.length}</span>/{totalRounds} picks made
          </p>
        </div>
        {teamPicker}
      </header>

      {/* The tally: every part of the roster, filled out of total */}
      <dl className={cn("grid gap-2", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4")}>
        {tally.map((t) => {
          const done = t.have >= t.of;
          return (
            <div key={t.label} className={cn("rounded-lg px-3 py-2", done ? "bg-primary/12 ring-1 ring-primary/40" : "bg-white/[0.04] ring-1 ring-white/10")}>
              <dt className="eyebrow text-[11px] text-muted-foreground">{t.label}</dt>
              <dd className="flex items-baseline gap-1">
                <span className={cn("num text-2xl", done ? "text-primary" : "text-foreground")}>{t.have}</span>
                <span className="num text-base text-muted-foreground">/ {t.of}</span>
                {done && <span className="eyebrow ml-auto text-[11px] text-primary">Full</span>}
              </dd>
            </div>
          );
        })}
      </dl>

      <h3 className="eyebrow flex items-baseline justify-between text-muted-foreground">
        <span>Starters · Movie 1 each month</span>
        {open.length > 0 ? <span className="text-primary">{open.length} open</span> : <span className="text-primary">all set</span>}
      </h3>

      {/* One slot per season month */}
      <ol
        className={cn("grid gap-2", compact ? "grid-cols-4" : "grid-cols-3 sm:grid-cols-4 md:grid-cols-6")}
        aria-label="Season months"
      >
        {months.map((m) => {
          const p = (byMonth.get(m) ?? [])[0];
          return (
            <li key={m} className="min-w-0">
              <button
                type="button"
                disabled={!p || !onOpen}
                onClick={() => p && onOpen?.(p.id)}
                aria-label={p ? `${MONTH_LONG[m]}: ${p.title}` : `${MONTH_LONG[m]}: open`}
                className={cn(
                  "relative block aspect-[2/3] w-full overflow-hidden rounded-lg text-left",
                  p ? "bg-black ring-1 ring-white/10" : "border-2 border-dashed border-primary/35 bg-primary/[0.04]",
                )}
              >
                {p ? (
                  <>
                    {p.poster_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.poster_url} alt="" className="absolute inset-0 size-full object-cover" />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center p-1.5 text-center text-[11px] leading-tight">{p.title}</span>
                    )}
                    {/* Month banner in that month's color */}
                    <span className="eyebrow absolute inset-x-0 top-0 px-1.5 py-0.5 text-center text-[11px] text-black" style={{ background: monthColor(m) }}>
                      {MONTH_SHORT[m]}
                    </span>
                  </>
                ) : (
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
                    <span className={cn("num text-muted-foreground", compact ? "text-lg" : "text-2xl")}>{MONTH_SHORT[m]}</span>
                    <span className="eyebrow text-[11px] text-primary">Open</span>
                  </span>
                )}
              </button>
              {!compact && <p className="mt-1 truncate text-xs text-muted-foreground">{p ? p.title : MONTH_LONG[m]}</p>}
            </li>
          );
        })}
      </ol>

      {benchSlots > 0 && (
        <div className="space-y-2">
          <h3 className="eyebrow flex items-baseline justify-between text-muted-foreground">
            <span>Backlot reserves · stacks or any month</span>
            <span className={bench.length >= benchSlots ? "text-primary" : ""}>{Math.min(bench.length, benchSlots)}/{benchSlots}</span>
          </h3>
          <ol className={cn("grid gap-2", compact ? "grid-cols-4" : "grid-cols-3 sm:grid-cols-4 md:grid-cols-6")}>
            {Array.from({ length: Math.max(benchSlots, bench.length) }, (_, i) => bench[i] ?? null).map((p, i) => (
              <li key={p?.id ?? `bench-${i}`} className="min-w-0">
                <button
                  type="button"
                  disabled={!p || !onOpen}
                  onClick={() => p && onOpen?.(p.id)}
                  aria-label={p ? `Reserve: ${p.title}` : "Open reserve spot"}
                  className={cn("relative block aspect-[2/3] w-full overflow-hidden rounded-lg", p ? "bg-black ring-1 ring-white/10" : "border-2 border-dashed border-white/15")}
                >
                  {p ? (
                    <>
                      {p.poster_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.poster_url} alt="" className="absolute inset-0 size-full object-cover" />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center p-1.5 text-center text-[11px] leading-tight">{p.title}</span>
                      )}
                      {(() => {
                        const m = releaseMonth(p.release_date);
                        const stack = !!m && byMonth.has(m);
                        return (
                          <span className={cn("eyebrow absolute inset-x-0 top-0 px-1.5 py-0.5 text-center text-[11px]", stack ? "bg-primary text-white" : "bg-black/75 text-white")}>
                            {stack ? "Stack" : "Reserve"}{m ? ` · ${MONTH_SHORT[m]}` : ""}
                          </span>
                        );
                      })()}
                    </>
                  ) : (
                    <span className="eyebrow absolute inset-0 flex items-center justify-center text-[11px] text-muted-foreground">Reserve</span>
                  )}
                </button>
                {!compact && <p className="mt-1 truncate text-xs text-muted-foreground">{p ? p.title : "Open"}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}

      {(actorSlots > 0 || directorSlots > 0 || talent.actor.length > 0 || talent.director.length > 0) && (
        <div className={cn("grid gap-3", compact ? "grid-cols-1" : "sm:grid-cols-2")}>
          {(["actor", "director"] as const).map((role) => {
            const list = talent[role];
            const slots = Math.max(role === "actor" ? actorSlots : directorSlots, list.length);
            if (!slots) return null;
            return (
              <div key={role} className="space-y-2">
                <h3 className="eyebrow flex items-baseline justify-between text-muted-foreground"><span>{role === "actor" ? "Actors" : "Directors"}</span><span className={list.length >= slots ? "text-primary" : ""}>{list.length}/{slots}</span></h3>
                <ul className="flex flex-wrap gap-2">
                  {Array.from({ length: slots }, (_, i) => list[i] ?? null).map((p, i) => (
                    <li key={p?.id ?? `open-${role}-${i}`} className="flex min-w-0 items-center gap-2">
                      {p ? (
                        <>
                          {p.poster_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.poster_url} alt="" className="size-10 shrink-0 rounded-full object-cover ring-2 ring-primary/60" />
                          ) : (
                            <span className="size-10 shrink-0 rounded-full bg-white/10 ring-2 ring-primary/60" />
                          )}
                          {!compact && <span className="max-w-32 truncate text-sm font-medium">{p.title}</span>}
                        </>
                      ) : (
                        <>
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-primary/35 text-primary">+</span>
                          {!compact && <span className="eyebrow text-[11px] text-primary">Open</span>}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
