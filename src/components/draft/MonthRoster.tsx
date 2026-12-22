"use client";

import { AlertTriangle, Check, Film } from "lucide-react";
import { cn } from "@/lib/utils";
import { MONTH_SHORT, monthColor, releaseMonth } from "@/utils/month-colors";

const MONTH_LONG = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface RosterPick {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  round: number;
  /** Overall pick number. */
  pick?: number;
  /** Projected points, when known (mock drafts). */
  points?: number;
  /** Set for actor and director picks (they score across months, so they get their own section). */
  role?: "actor" | "director";
  /** For talent: their movies. */
  note?: string;
}

function day(iso: string | null): string {
  if (!iso) return "Date TBA";
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * A team's roster laid out by release month, like a fantasy roster by position: every season month
 * shows the movies that play in it, empty months stand out, and a strip on top shows coverage at a glance.
 */
export function MonthRoster({
  picks,
  months,
  totalRounds,
  heading,
  teamPicker,
  talentSlots,
}: {
  picks: RosterPick[];
  months: number[];
  totalRounds: number;
  heading: string;
  teamPicker?: React.ReactNode;
  /** Actor and director picks each team makes; shows those spots (filled and open). */
  talentSlots?: { actor: number; director: number };
}) {
  const byMonth = new Map<number, RosterPick[]>();
  const other: RosterPick[] = [];
  const talent = { actor: picks.filter((p) => p.role === "actor"), director: picks.filter((p) => p.role === "director") };
  for (const p of picks.filter((x) => !x.role)) {
    const m = releaseMonth(p.release_date);
    if (m && months.includes(m)) byMonth.set(m, [...(byMonth.get(m) ?? []), p]);
    else other.push(p);
  }
  const empty = months.filter((m) => !byMonth.has(m));
  const left = Math.max(0, totalRounds - picks.length);

  return (
    <section className="overflow-hidden rounded-xl border border-white/10 bg-card/40">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold">{heading}</h2>
          <p className="text-xs text-muted-foreground">
            {picks.length} of {totalRounds} picks · {left} left · {months.length - empty.length}/{months.length} months covered
          </p>
        </div>
        {teamPicker}
      </header>

      {/* Coverage strip */}
      <div className="grid gap-1 px-4 py-3" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
        {months.map((m) => {
          const n = byMonth.get(m)?.length ?? 0;
          return (
            <div key={m} className="text-center">
              <div
                className={cn("flex h-8 items-center justify-center rounded-md text-xs font-bold", n ? "text-black" : "border border-dashed border-white/20 text-white/40")}
                style={n ? { background: monthColor(m) } : undefined}
              >
                {n ? (n > 1 ? `×${n}` : <Check className="size-4" strokeWidth={3} />) : "—"}
              </div>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{MONTH_SHORT[m]}</p>
            </div>
          );
        })}
      </div>
      {empty.length > 0 && (
        <p className="flex items-center gap-1.5 px-4 pb-3 text-xs font-medium text-amber-300">
          <AlertTriangle className="size-3.5" /> Still need: {empty.map((m) => MONTH_LONG[m]).join(", ")}
        </p>
      )}

      {/* Roster table, one row per month */}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-white/10 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            <th className="w-24 px-4 py-2 font-semibold">Month</th>
            <th className="px-2 py-2 font-semibold">Movie</th>
            <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">Opens</th>
            <th className="px-4 py-2 text-right font-semibold">Pick</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => {
            const list = byMonth.get(m) ?? [];
            const rows = list.length ? list : [null];
            return rows.map((p, i) => (
              <tr key={`${m}-${i}`} className="border-b border-white/5 last:border-0">
                {i === 0 && (
                  <td rowSpan={rows.length} className="px-4 py-2 align-top">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
                      <span className="size-2.5 rounded-full" style={{ background: monthColor(m) }} />
                      {MONTH_SHORT[m]}
                    </span>
                  </td>
                )}
                {p ? (
                  <>
                    <td className="px-2 py-2">
                      <span className="flex items-center gap-2.5">
                        {p.poster_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.poster_url} alt="" className="h-10 w-7 shrink-0 rounded object-cover" />
                        ) : (
                          <span className="flex h-10 w-7 shrink-0 items-center justify-center rounded bg-white/5"><Film className="size-3.5 opacity-40" /></span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{p.title}</span>
                          {p.points != null && <span className="block text-xs tabular-nums text-muted-foreground">{p.points.toFixed(1)} proj.</span>}
                        </span>
                      </span>
                    </td>
                    <td className="hidden px-2 py-2 text-right text-xs text-muted-foreground sm:table-cell">{day(p.release_date)}</td>
                    <td className="px-4 py-2 text-right text-xs tabular-nums text-muted-foreground">R{p.round}{p.pick ? ` · #${p.pick}` : ""}</td>
                  </>
                ) : (
                  <td colSpan={3} className="px-2 py-2 text-xs italic text-amber-300/80">Empty: no movie opening this month yet</td>
                )}
              </tr>
            ));
          })}
          {other.length > 0 && (
            <>
              <tr className="border-b border-white/10 bg-white/[0.02]">
                <td colSpan={4} className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Outside the regular season</td>
              </tr>
              {other.map((p) => (
                <tr key={p.id} className="border-b border-white/5 last:border-0">
                  <td className="px-4 py-2 text-xs text-muted-foreground">{releaseMonth(p.release_date) ? MONTH_SHORT[releaseMonth(p.release_date)!] : "TBA"}</td>
                  <td className="truncate px-2 py-2 font-medium">{p.title}</td>
                  <td className="hidden px-2 py-2 text-right text-xs text-muted-foreground sm:table-cell">{day(p.release_date)}</td>
                  <td className="px-4 py-2 text-right text-xs tabular-nums text-muted-foreground">R{p.round}{p.pick ? ` · #${p.pick}` : ""}</td>
                </tr>
              ))}
            </>
          )}
        </tbody>
      </table>

      {(talentSlots || talent.actor.length > 0 || talent.director.length > 0) && (
        <div className="grid gap-3 border-t border-white/10 p-4 sm:grid-cols-2">
          {(["actor", "director"] as const).map((role) => {
            const list = talent[role];
            const slots = Math.max(talentSlots?.[role] ?? 0, list.length);
            return (
              <div key={role}>
                <p className="mb-2 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>{role === "actor" ? "Actors" : "Directors"}</span>
                  {talentSlots && <span className="normal-case tracking-normal">{list.length}/{talentSlots[role]}</span>}
                </p>
                <ul className="space-y-1.5">
                  {Array.from({ length: slots }, (_, i) => list[i] ?? null).map((p, i) => (
                    <li key={p?.id ?? `open-${role}-${i}`} className="flex items-center gap-2.5 text-sm">
                      {p ? (
                        <>
                          {p.poster_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.poster_url} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                          ) : (
                            <span className="size-9 shrink-0 rounded-full bg-white/10" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{p.title}</span>
                            <span className="block truncate text-xs text-muted-foreground">{p.note ?? (p.points != null ? `${p.points.toFixed(1)} proj.` : "")}</span>
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">R{p.round}</span>
                        </>
                      ) : (
                        <>
                          <span className="size-9 shrink-0 rounded-full border border-dashed border-white/20" />
                          <span className="text-xs italic text-amber-300/80">Open {role} spot</span>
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

/** Color key for the draft board. */
export function MonthLegend({ months }: { months: number[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {months.map((m) => (
        <span key={m} className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm" style={{ background: monthColor(m) }} />
          {MONTH_SHORT[m]}
        </span>
      ))}
    </div>
  );
}
