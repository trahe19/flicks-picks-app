"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Clapperboard, Film, User } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { monthColor } from "@/utils/month-colors";
import { teamViewAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { TeamView } from "@/services/team-view.service";

const SHORT = ["", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/**
 * A critic's name in the standings that opens their team: every month's starters with what they
 * scored (movies that are out) or are projected to score (not yet), their reserves, and a trade link.
 */
export function TeamPeek({ guildId, criticId, isMe, children }: { guildId: string; criticId: string; isMe: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [team, setTeam] = useState<TeamView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = async () => {
    setOpen(true);
    if (team) return;
    setError(null);
    const r = await teamViewAction(guildId, criticId);
    if (r.team) setTeam(r.team);
    else setError(r.error ?? "Couldn't load that team.");
  };
  return (
    <>
      <button type="button" onClick={load} className="flex min-w-0 items-center gap-2 text-left hover:[&_.pl-name]:underline">
        {children}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto border-primary/25 bg-[#0c0608]/95 backdrop-blur-xl">
          <DialogHeader>
            <p className="eyebrow text-[#ff3347]/80">{isMe ? "Your team" : "Team"}</p>
            <DialogTitle className="text-xl">{team ? team.teamName?.trim() || team.name : "Loading…"}</DialogTitle>
            <DialogDescription className="sr-only">Starters by month with scores and projections.</DialogDescription>
          </DialogHeader>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {!team && !error && <div className="h-40 animate-pulse rounded-xl bg-white/5" />}
          {team && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <div className="ticket rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <p className="eyebrow text-[11px] text-muted-foreground">Scored so far</p>
                  <p className="num text-3xl text-[#f7f3ea]">{team.scored.toFixed(1)}</p>
                </div>
                <div className="ticket rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <p className="eyebrow text-[11px] text-muted-foreground">Projected still to come</p>
                  <p className="num text-3xl text-primary">{team.projected.toFixed(1)}</p>
                </div>
              </div>

              <ul className="scoreboard divide-y divide-white/8 overflow-hidden">
                {team.months.map((m) => (
                  <li key={m.month} className="grid grid-cols-[3rem_1fr] gap-3 px-3 py-2.5">
                    <div className="flex flex-col items-center gap-0.5 pt-0.5">
                      <span className="num flex h-7 w-11 items-center justify-center rounded-md text-base text-black" style={{ background: monthColor(m.month) }}>
                        {SHORT[m.month]}
                      </span>
                      <span className="num text-sm text-muted-foreground">{m.total.toFixed(1)}</span>
                    </div>
                    <ul className="min-w-0 space-y-1.5">
                      {m.rows.map((r) => (
                        <li key={r.key} className="flex items-center gap-2.5">
                          {r.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.image} alt="" className={cn("shrink-0 object-cover", r.kind === "movie" ? "h-11 w-8 rounded" : "size-8 rounded-full")} />
                          ) : (
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/8">
                              {r.kind === "actor" ? <User className="size-3.5" /> : r.kind === "director" ? <Clapperboard className="size-3.5" /> : <Film className="size-3.5" />}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            {r.href ? (
                              <Link href={r.href} className="block truncate text-sm font-medium hover:underline">{r.title}</Link>
                            ) : (
                              <p className="truncate text-sm font-medium">{r.title}</p>
                            )}
                            <p className="truncate text-[11px] text-muted-foreground">
                              {r.kind !== "movie" && <span className="eyebrow mr-1 text-[10px] text-primary">{r.kind}</span>}
                              {r.sub}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className={cn("num text-lg leading-none", r.status === "scored" ? "text-[#f7f3ea]" : "text-primary/90")}>{r.points.toFixed(1)}</p>
                            <p className="eyebrow text-[9px] text-muted-foreground">{r.status === "scored" ? "Scored" : r.status === "pending" ? "Out · pending" : "Proj."}</p>
                          </div>
                        </li>
                      ))}
                      {m.open > 0 && <li className="text-[11px] text-muted-foreground">{m.open} open spot{m.open === 1 ? "" : "s"}</li>}
                    </ul>
                  </li>
                ))}
              </ul>

              {team.reserves.length > 0 && (
                <div>
                  <p className="eyebrow mb-1.5 text-muted-foreground">Backlot reserves</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {team.reserves.map((r) => (
                      <li key={r.key} className="rounded-full border border-white/10 px-2.5 py-1 text-xs">
                        {r.title}
                        {r.month ? <span className="text-muted-foreground"> · {SHORT[r.month]}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!isMe && (
                <Link href={`/guilds/${guildId}/trades?with=${criticId}`} className="flex items-center justify-center gap-2 rounded-full bg-primary py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
                  <ArrowLeftRight className="size-4" /> Propose a trade
                </Link>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
