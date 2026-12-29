import Link from "next/link";
import { ArrowRight, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Guild } from "@/types";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "G").slice(0, 2)).toUpperCase();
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
 * A guild as the main event, in the site's colors (charcoal and gold): a crest with its initials,
 * your roster's posters fanned out over a dimmed wall of them, your rank big in gold, and this
 * month's matchup right on the card.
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
      ? { text: "Bye this month", tone: "muted" as const }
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

  return (
    <Link
      href={`/guilds/${guild.id}`}
      className={cn(
        "group relative block overflow-hidden rounded-3xl border border-white/10 bg-card transition duration-300 hover:-translate-y-1 hover:border-primary/50 hover:shadow-[0_24px_60px_-30px_var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        wide && "sm:col-span-2",
      )}
    >
      {/* Gold hairline along the top, brighter on hover */}
      <span aria-hidden className="absolute inset-x-6 top-0 z-10 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-100" />
      <div className={cn("relative overflow-hidden", drafted ? cn("h-64 sm:h-72", wide && "sm:h-80") : "h-44")}>
        {/* Blurred wall of posters */}
        {posters.length > 0 && (
          <div aria-hidden className="absolute inset-0 grid scale-125 grid-cols-4 opacity-35 blur-2xl grayscale-[35%] transition duration-700 group-hover:opacity-50">
            {[...posters, ...posters, ...posters, ...posters].slice(0, 8).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt="" className="size-full object-cover" />
            ))}
          </div>
        )}
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(100deg,var(--card)_28%,color-mix(in_oklab,var(--card)_70%,transparent)_60%,transparent)]" />

        {/* Poster fan */}
        <div className="absolute inset-y-0 right-0 flex w-[55%] items-center justify-end pr-5 [perspective:900px]">
          {posters.length ? (
            posters.slice(0, 4).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src}
                src={src}
                alt=""
                className="h-40 w-[106px] rounded-lg object-cover shadow-2xl ring-1 ring-white/15 transition duration-500 ease-out group-hover:[transform:var(--fan)] sm:h-48 sm:w-32"
                style={
                  {
                    marginLeft: i ? -56 : 0,
                    zIndex: 10 - i,
                    transform: `rotate(${(i - 1.5) * 5}deg) translateY(${Math.abs(i - 1.5) * 6}px)`,
                    "--fan": `rotate(${(i - 1.5) * 11}deg) translateX(${(i - 1.5) * 14}px) translateY(${Math.abs(i - 1.5) * 10 - 8}px) rotateY(-8deg)`,
                  } as React.CSSProperties
                }
              />
            ))
          ) : null}
        </div>

        <div className="relative flex h-full flex-col justify-between p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="relative flex size-14 shrink-0 items-center justify-center transition duration-300 group-hover:scale-105">
              {/* Crest: a shield outlined in gold with the guild's initials */}
              <svg viewBox="0 0 56 64" aria-hidden className="absolute inset-0 size-full">
                <path d="M28 2 52 10v20c0 16-10.5 26-24 32C14.5 56 4 46 4 30V10Z" className="fill-background/80 stroke-primary" strokeWidth="2" />
                <path d="M28 8 46 14v16c0 12-7.8 20-18 25C17.8 50 10 42 10 30V14Z" className="fill-none stroke-primary/30" strokeWidth="1" />
              </svg>
              <span className="relative -mt-1 font-[family-name:var(--font-display)] text-lg font-semibold text-primary">{initials(guild.name)}</span>
            </span>
            <div className="min-w-0 pt-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-primary">
                  {guild.is_simulation ? "Replay" : `Season ${guild.season_year}`}
                </span>
              </div>
              <p className="line-clamp-2 max-w-[15rem] font-[family-name:var(--font-display)] text-2xl font-bold leading-tight text-white drop-shadow sm:text-3xl">{guild.name}</p>
            </div>
          </div>

          <div className="space-y-3">
            {record && drafted ? (
              <div className="flex items-end gap-3">
                <span className="font-[family-name:var(--font-display)] font-semibold leading-none tabular-nums text-primary" style={{ fontSize: "clamp(2.75rem, 7vw, 4rem)" }}>
                  {ordinal(record.rank)}
                </span>
                <span className="pb-1.5 text-sm leading-tight text-white/70">
                  of {record.of}
                  <span className="block font-bold tabular-nums text-white">
                    {record.wins}–{record.losses}
                  </span>
                </span>
              </div>
            ) : (
              <p className="text-lg font-bold text-white">Draft coming up</p>
            )}
            {matchup && status && (
              <div className="flex max-w-[17rem] items-center gap-2 rounded-full bg-black/55 py-1 pl-2.5 pr-1 text-xs text-white ring-1 ring-white/10 backdrop-blur">
                <Swords className="size-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate">
                  {matchup.bye ? "This month" : <>vs <b>{matchup.opponent}</b></>}
                  {!matchup.bye && matchup.mine !== null && matchup.theirs !== null && (
                    <span className="ml-1 tabular-nums text-white/60">
                      {matchup.mine.toFixed(1)}–{matchup.theirs.toFixed(1)}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                    status.tone === "win" ? "bg-primary text-primary-foreground" : status.tone === "loss" ? "bg-white/10 text-white/80 ring-1 ring-white/15" : "bg-white/10 text-white",
                  )}
                >
                  {status.text}
                </span>
              </div>
            )}
          </div>
        </div>

        <span className="absolute bottom-5 right-5 flex size-10 translate-x-2 items-center justify-center rounded-full bg-primary text-primary-foreground opacity-0 shadow-xl transition duration-300 group-hover:translate-x-0 group-hover:opacity-100 sm:bottom-6 sm:right-6">
          <ArrowRight className="size-5" />
        </span>
      </div>
    </Link>
  );
}
