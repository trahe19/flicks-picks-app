import Link from "next/link";
import { ArrowRight, Film, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Guild } from "@/types";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Every guild gets its own color, the same every visit. */
function hueOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 360;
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
 * A guild as the main event: its own color and crest, your roster's posters fanned out over a
 * blurred wall of them, your rank big and bold, and this month's matchup right on the card.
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
  const hue = hueOf(guild.id);
  const accent = `oklch(0.78 0.17 ${hue})`;
  const deep = `oklch(0.42 0.16 ${hue})`;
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
        "group relative block overflow-hidden rounded-3xl p-[1.5px] transition duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        wide && "sm:col-span-2",
      )}
      style={{ boxShadow: `0 20px 60px -25px ${accent}` }}
    >
      {/* Spinning color edge */}
      <span
        aria-hidden
        className="absolute -inset-[60%] animate-spin opacity-60 transition-opacity duration-300 [animation-duration:7s] group-hover:opacity-100"
        style={{ background: `conic-gradient(from 0deg, transparent 0 55%, ${accent} 70%, #fff 75%, ${accent} 80%, transparent 95%)` }}
      />
      <div className={cn("relative h-64 overflow-hidden rounded-[calc(1.5rem-1.5px)] bg-neutral-950 sm:h-72", wide && "sm:h-80")}>
        {/* Blurred wall of posters */}
        {posters.length > 0 && (
          <div aria-hidden className="absolute inset-0 grid scale-125 grid-cols-4 opacity-50 blur-2xl saturate-150 transition duration-700 group-hover:opacity-70">
            {[...posters, ...posters, ...posters, ...posters].slice(0, 8).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt="" className="size-full object-cover" />
            ))}
          </div>
        )}
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 15% 20%, ${deep} 0%, transparent 60%), linear-gradient(100deg, rgba(10,10,10,.96) 25%, rgba(10,10,10,.6) 60%, rgba(10,10,10,.15))` }} />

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
          ) : (
            <Film className="mr-8 size-24 text-white/10" />
          )}
        </div>

        <div className="relative flex h-full flex-col justify-between p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span
              className="flex size-14 shrink-0 items-center justify-center rounded-2xl text-xl font-black text-black shadow-lg ring-2 ring-white/20 transition duration-300 group-hover:rotate-[-6deg] group-hover:scale-110"
              style={{ background: `linear-gradient(135deg, #fff -20%, ${accent} 45%, ${deep})` }}
            >
              {initials(guild.name)}
            </span>
            <div className="min-w-0 pt-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.25em]" style={{ color: accent }}>
                  {guild.is_simulation ? "Replay" : `Season ${guild.season_year}`}
                </span>
              </div>
              <p className="line-clamp-2 max-w-[15rem] font-[family-name:var(--font-display)] text-2xl font-bold leading-tight text-white drop-shadow sm:text-3xl">{guild.name}</p>
            </div>
          </div>

          <div className="space-y-3">
            {record ? (
              <div className="flex items-end gap-3">
                <span className="font-black leading-none tabular-nums text-white" style={{ fontSize: "clamp(2.75rem, 7vw, 4rem)", textShadow: `0 0 30px ${accent}` }}>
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
                <Swords className="size-3.5 shrink-0" style={{ color: accent }} />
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
                    status.tone === "win" ? "bg-emerald-400 text-black" : status.tone === "loss" ? "bg-rose-500 text-white" : "bg-white/15 text-white",
                  )}
                >
                  {status.text}
                </span>
              </div>
            )}
          </div>
        </div>

        <span className="absolute bottom-5 right-5 flex size-10 translate-x-2 items-center justify-center rounded-full bg-white text-black opacity-0 shadow-xl transition duration-300 group-hover:translate-x-0 group-hover:opacity-100 sm:bottom-6 sm:right-6">
          <ArrowRight className="size-5" />
        </span>
      </div>
    </Link>
  );
}
