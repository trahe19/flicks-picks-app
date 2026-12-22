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
  /** One line that sells it. */
  hook: string;
  /** How it works, in a sentence or two. */
  body: () => string;
  /** Ways to play. Practice modes are unlimited and don't affect stats. */
  modes: Array<{ label: string; note: string }>;
  /** Neon color for the cabinet's glow. */
  color: string;
  /** Not playable yet: shows "Coming soon" and doesn't link. */
  soon?: boolean;
};

const CABINETS: Cabinet[] = [
  {
    href: "/arcade/goat",
    icon: Dices,
    title: "GOAT Draft",
    tag: "Daily",
    hook: "Build the greatest movie team of all time.",
    body: () => "Spin each slot, then draft from the all-time greats: genre picks, a star, a director and more. Ten picks, and the scores stay hidden until you choose.",
    modes: [
      { label: "Daily", note: "Same spins for everyone. Keeps your streak alive." },
      { label: "vs Bot", note: "Unlimited practice." },
      { label: "Versus", note: "Pass the phone and draft against a friend." },
    ],
    color: "#f5b942",
  },
  {
    href: "/arcade/quiz",
    icon: HelpCircle,
    title: "Movie Quiz",
    tag: "Daily",
    hook: "How well do you really know movies?",
    body: () => "Ten questions, 15 seconds each. Name the year, the blurred poster, the director, the star and the bigger box office hit.",
    modes: [
      { label: "Daily", note: "One shot a day, same quiz for everyone." },
      { label: "Practice", note: "A fresh quiz every time, unlimited." },
    ],
    color: "#ff8a3d",
  },
  {
    href: "/arcade/monthly",
    icon: CalendarRange,
    title: "Monthly Challenge",
    tag: "Monthly",
    hook: "Run a studio on $100,000.",
    body: () => `Sign 3 movies, 2 actors and a director releasing in ${monthLabel(openMonth())}, all under the cap. Most FlicksPoints when the month ends wins.`,
    modes: [
      { label: "This month", note: "One lineup. It locks when the month starts." },
      { label: "Practice", note: "Replay past months, graded against the best lineup. Premium." },
    ],
    color: "#ff4fa3",
  },
  {
    href: "/arcade/box-office",
    icon: Target,
    title: "Box Office Call",
    tag: "Weekly",
    hook: "Think you can call a hit?",
    body: () => "Guess each new release's opening weekend before it opens. The closer your number, the higher you climb the leaderboard.",
    modes: [{ label: "Every weekend", note: "Call as many openings as you like." }],
    color: "#3ee6c1",
  },
  {
    href: "/arcade/oscars",
    icon: Trophy,
    title: "Oscar Ballot",
    tag: "Yearly",
    hook: "Beat your friends on Oscar night.",
    body: () => "Pick the winner in every category before the show. Opens when the nominees are announced.",
    modes: [{ label: "Once a year", note: "Picks lock when the show starts." }],
    color: "#7aa2ff",
  },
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
        <p className="mx-auto max-w-xl pt-2 text-sm text-muted-foreground">
          Quick movie games between matchups. Play the dailies to keep your streak going, then practice as much as you want.
        </p>
      </header>

      {/* One row of cabinets: scrolls sideways, so it stays even as games come and go. */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-6 pt-2">
        {cabinets.map(({ href, icon: Icon, title, tag, hook, body, modes, color, soon }) => {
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
              <div className="relative flex h-full flex-col gap-3">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 opacity-30"
                  style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,0.07) 0 1px, transparent 1px 3px)" }}
                />
                <Icon className="mx-auto size-9 transition group-hover:scale-110" style={{ color, filter: `drop-shadow(0 0 8px ${color})` }} />
                <p className="relative text-center text-base font-semibold leading-snug text-white">{hook}</p>
                <p className="relative text-center text-sm text-white/70">{body()}</p>
                <ul className="relative mt-auto space-y-1.5 border-t border-white/10 pt-3 text-xs">
                  {modes.map((m) => (
                    <li key={m.label} className="flex gap-2">
                      <span className="shrink-0 font-mono font-bold uppercase tracking-wider" style={{ color }}>{m.label}</span>
                      <span className="text-white/65">{m.note}</span>
                    </li>
                  ))}
                </ul>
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
