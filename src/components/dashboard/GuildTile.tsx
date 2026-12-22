import Link from "next/link";
import { Film, Trophy } from "lucide-react";
import type { Guild } from "@/types";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** A guild at a glance: your roster's posters behind the name, your rank and record up front. */
export function GuildTile({
  guild,
  record,
  posters,
}: {
  guild: Guild;
  record?: { wins: number; losses: number; rank: number; of: number };
  posters: string[];
}) {
  return (
    <Link
      href={`/guilds/${guild.id}`}
      className="group relative flex h-40 overflow-hidden rounded-2xl border border-white/10 bg-card transition hover:-translate-y-0.5 hover:border-primary/60"
    >
      {/* Poster fan */}
      <div className="absolute inset-y-0 right-0 flex w-3/5 items-center justify-end pr-3">
        {posters.length ? (
          posters.slice(0, 4).map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt=""
              className="h-32 w-[86px] rounded-md object-cover shadow-xl ring-1 ring-black/40 transition duration-300 group-hover:translate-y-[-2px]"
              style={{ marginLeft: i ? -34 : 0, transform: `rotate(${(i - 1.5) * 4}deg)`, zIndex: 10 - i }}
            />
          ))
        ) : (
          <Film className="mr-6 size-16 text-white/10" />
        )}
      </div>
      <div className="absolute inset-0 bg-linear-to-r from-card via-card/95 to-transparent" />
      <div className="relative flex flex-col justify-between p-5">
        <div>
          {guild.is_simulation && <span className="mb-1 inline-block rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Replay</span>}
          <p className="font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">{guild.name}</p>
          <p className="text-xs text-muted-foreground">Season {guild.season_year}</p>
        </div>
        {record ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground">
              <Trophy className="size-3.5" /> {ordinal(record.rank)} of {record.of}
            </span>
            <span className="text-sm font-semibold tabular-nums">{record.wins}–{record.losses}</span>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">Draft coming up</span>
        )}
      </div>
    </Link>
  );
}
