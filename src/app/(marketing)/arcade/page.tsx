import type { Metadata } from "next";
import Link from "next/link";
import { CalendarRange, Dices, HelpCircle, Target, Trophy } from "lucide-react";
import { monthLabel, openMonth } from "@/utils/challenge";
import { ballotSeason } from "@/services/ballots.service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Arcade" };
export const revalidate = 3600;

type Cabinet = {
  href: string;
  icon: typeof Dices;
  title: string;
  tag: string;
  body: () => string;
  /** Neon color for the cabinet's glow. */
  color: string;
  /** Not playable yet: shows "Coming soon" and doesn't link. */
  soon?: boolean;
};

const CABINETS: Cabinet[] = [
  { href: "/arcade/goat", icon: Dices, title: "GOAT Draft", tag: "Daily", body: () => "10 spins, all-time movies. Same spins for everyone, new ones every midnight.", color: "#f5b942" },
  { href: "/arcade/quiz", icon: HelpCircle, title: "Movie Quiz", tag: "Daily", body: () => "10 questions, 15 seconds each: years, posters, directors, stars and box office.", color: "#ff8a3d" },
  { href: "/arcade/monthly", icon: CalendarRange, title: "Monthly Challenge", tag: "Monthly", body: () => `${monthLabel(openMonth())}: $100,000 for 3 movies, 2 actors and a director.`, color: "#ff4fa3" },
  { href: "/arcade/box-office", icon: Target, title: "Box Office Call", tag: "Weekly", body: () => "Call the opening weekend. Closest to the real number climbs the board.", color: "#3ee6c1" },
  { href: "/arcade/oscars", icon: Trophy, title: "Oscar Ballot", tag: "Yearly", body: () => "Pick the winner in every category before the show. Opens when the nominees are announced.", color: "#7aa2ff" },
];

/** Every game as an arcade cabinet: marquee, screen, start button. */
export default async function ArcadeHub() {
  // The Oscar Ballot opens once this season's nominees are on file.
  const oscarsOpen = (await ballotSeason().catch(() => null)) !== null;
  const cabinets = CABINETS.map((c) => (c.href === "/arcade/oscars" && !oscarsOpen ? { ...c, soon: true } : c));

  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <header className="space-y-2 text-center">
        <h1
          className="font-mono text-5xl font-black uppercase tracking-[0.25em] text-primary sm:text-6xl"
          style={{ textShadow: "0 0 12px color-mix(in oklch, var(--primary) 70%, transparent), 0 0 32px color-mix(in oklch, var(--primary) 40%, transparent)" }}
        >
          Arcade
        </h1>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted-foreground">
          Insert coin · <span className="text-foreground">free play</span> · progress saves
        </p>
      </header>

      {/* One row of cabinets: scrolls sideways, so it stays even as games come and go. */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-6 pt-2">
        {cabinets.map(({ href, icon: Icon, title, tag, body, color, soon }) => {
          const Tag = soon ? "div" : Link;
          return (
          <Tag
            key={href}
            href={soon ? undefined! : href}
            aria-disabled={soon || undefined}
            className={cn(
              "group relative flex w-64 shrink-0 snap-start flex-col overflow-hidden rounded-t-[1.75rem] rounded-b-lg border-2 bg-neutral-950 transition duration-200 sm:w-72",
              soon ? "opacity-60 grayscale-[40%]" : "hover:-translate-y-1",
            )}
            style={{ borderColor: color, boxShadow: `0 0 0 1px ${color}33, 0 0 24px ${color}40` }}
          >
            {/* Marquee */}
            <div className="relative px-4 py-3 text-center" style={{ background: `linear-gradient(180deg, ${color}55, ${color}14)` }}>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] opacity-80" style={{ color }}>{tag}</p>
              <p className="font-mono text-lg font-black uppercase tracking-wider text-white" style={{ textShadow: `0 0 10px ${color}` }}>{title}</p>
            </div>

            {/* Screen */}
            <div className="mx-4 mt-3 flex-1 rounded-md border border-white/10 bg-black p-4">
              <div className="relative flex h-full flex-col items-center justify-center gap-3 text-center">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 opacity-30"
                  style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,0.07) 0 1px, transparent 1px 3px)" }}
                />
                <Icon className="size-10 transition group-hover:scale-110" style={{ color, filter: `drop-shadow(0 0 8px ${color})` }} />
                <p className="relative text-sm text-white/80">{body()}</p>
              </div>
            </div>

            {/* Control panel */}
            <div className="flex items-center justify-between px-4 py-4">
              <span className="flex gap-1.5" aria-hidden>
                <span className="size-3 rounded-full" style={{ background: color }} />
                <span className="size-3 rounded-full bg-white/25" />
                <span className="size-3 rounded-full bg-white/25" />
              </span>
              <span
                className={cn("rounded-full px-3 py-1 font-mono text-xs font-bold uppercase tracking-widest text-black transition", !soon && "group-hover:animate-pulse")}
                style={{ background: color }}
              >
                {soon ? "Coming soon" : "Press start"}
              </span>
            </div>
          </Tag>
          );
        })}
      </div>
    </main>
  );
}
