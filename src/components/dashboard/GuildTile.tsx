import Link from "next/link";
import { GuildEmblem } from "@/components/brand/GuildEmblem";
import { ArrowRight, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Guild } from "@/types";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}


export interface GuildTileMatchup {
  opponent: string;
  mine: number | null;
  theirs: number | null;
  final: boolean;
  bye: boolean;
  won: boolean | null;
}

/**
 * A guild as an admit-one ticket: the guild's emblem on the stub, then its name, your rank and record,
 * and this month's matchup. Every ticket is the same size, drafted or not.
 */
export function GuildTile({
  guild,
  record,
  posters,
  matchup,
  wide = false,
}: {
  guild: Guild;
  record?: { wins: number; losses: number; rank: number; of: number };
  posters: string[];
  matchup?: GuildTileMatchup | null;
  /** Spans the whole row (when it's your only guild). */
  wide?: boolean;
}) {
  // Before the draft there's nothing to rank yet, so the tile stays short and says what's next.
  const drafted = posters.length > 0 || (!!record && record.wins + record.losses > 0);
  const lead = matchup && !matchup.bye && matchup.mine !== null && matchup.theirs !== null ? matchup.mine - matchup.theirs : null;
  const status = !matchup
    ? null
    : matchup.bye
      ? { text: "Field", tone: "muted" as const }
      : matchup.final
        ? matchup.won === null
          ? { text: "Tied", tone: "muted" as const }
          : matchup.won
            ? { text: "Won", tone: "win" as const }
            : { text: "Lost", tone: "loss" as const }
        : lead === null || lead === 0
          ? { text: "Live", tone: "muted" as const }
          : lead > 0
            ? { text: `Up ${lead.toFixed(1)}`, tone: "win" as const }
            : { text: `Down ${Math.abs(lead).toFixed(1)}`, tone: "loss" as const };

  const emblem = (guild as Guild & { emblem?: string | null }).emblem ?? null;

  return (
    <Link
      href={`/guilds/${guild.id}`}
      className={cn(
        "group relative flex h-36 overflow-hidden rounded-xl border border-white/10 bg-[#0c0608] transition duration-300 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-[0_20px_50px_-28px_var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-40",
        wide && "sm:col-span-2",
      )}
    >
      {/* Stub: the emblem, torn off along a perforated line */}
      <div className="relative flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 bg-[linear-gradient(160deg,rgba(255,51,71,0.16),transparent_70%)] sm:w-24">
        <GuildEmblem emblem={emblem} seed={guild.id} className="size-11 transition duration-300 group-hover:scale-105 sm:size-12" />
        <span className="eyebrow text-[10px] text-primary/80">Admit one</span>
        <span aria-hidden className="absolute inset-y-3 right-0 border-r-2 border-dashed border-white/15" />
        <span aria-hidden className="absolute -right-2.5 -top-2.5 size-5 rounded-full bg-background" />
        <span aria-hidden className="absolute -bottom-2.5 -right-2.5 size-5 rounded-full bg-background" />
      </div>

      {/* Body */}
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3 sm:p-4">
        <div className="min-w-0">
          <p className="eyebrow text-primary">{guild.is_simulation ? `Replay · ${guild.season_year}` : `Season ${guild.season_year}`}</p>
          <p className="line-clamp-2 text-lg font-bold leading-tight text-white sm:text-xl">{guild.name}</p>
        </div>

        <div className="space-y-1.5">
          {record && drafted ? (
            <div className="flex items-baseline gap-3">
              <span className="num text-3xl leading-none text-primary sm:text-4xl">{ordinal(record.rank)}</span>
              <span className="text-sm text-white/70">
                of {record.of} · <span className="num text-lg text-white">{record.wins}-{record.losses}</span>
              </span>
            </div>
          ) : (
            <p className="text-sm font-semibold text-white/85">Draft coming up</p>
          )}
          {matchup && status && (
            <div className="flex max-w-full items-center gap-2 text-xs text-white/85">
              <Swords className="size-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">
                {matchup.bye ? "vs the Field" : <>vs <b>{matchup.opponent}</b></>}
                {!matchup.bye && matchup.mine !== null && matchup.theirs !== null && (
                  <span className="ml-1 num text-sm text-white/60">
                    {matchup.mine.toFixed(1)}-{matchup.theirs.toFixed(1)}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                  status.tone === "win" ? "bg-primary text-primary-foreground" : "bg-white/10 text-white/85 ring-1 ring-white/15",
                )}
              >
                {status.text}
              </span>
            </div>
          )}
        </div>
      </div>

      <ArrowRight aria-hidden className="absolute right-3 top-3 size-4 text-white/30 transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
}
