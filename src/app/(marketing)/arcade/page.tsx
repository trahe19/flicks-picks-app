import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownUp, CalendarRange, Dices, Film, Grid3x3, HelpCircle, Target, Trophy } from "lucide-react";
import { PlayedChip, type DailyGame } from "@/components/arcade/PlayedChip";
import { monthLabel, openMonth } from "@/utils/challenge";
import { ballotSeason } from "@/services/ballots.service";
import { awardsDates } from "@/services/playoff.service";
import { nominationsOut, oscarNightLive } from "@/services/oscars-sync.service";

export const metadata: Metadata = { title: "Arcade" };
export const revalidate = 300;

type Game = { href: string; icon: typeof Dices; title: string; line: string; daily?: DailyGame; status?: ReactNode };

const DAILIES: Game[] = [
  { href: "/arcade/goat", icon: Dices, title: "GOAT Draft", line: "Draft the greatest team of all time.", daily: "goat" },
  { href: "/arcade/quiz", icon: HelpCircle, title: "Movie Quiz", line: "Ten questions, 15 seconds each.", daily: "quiz" },
  { href: "/arcade/frames", icon: Film, title: "Frame by Frame", line: "Name the movie from one still.", daily: "frames" },
  { href: "/arcade/grid", icon: Grid3x3, title: "Movie Grid", line: "Nine squares, nine guesses.", daily: "grid" },
  { href: "/arcade/higher-lower", icon: ArrowDownUp, title: "Higher or Lower", line: "Box office or critics: which beat which?", daily: "hilo" },
];

const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default function ArcadeHub() {
  const season = ballotSeason();
  const dates = awardsDates(season);
  const oscarStatus = oscarNightLive(season) ? (
    <span className="font-semibold text-primary">Live now</span>
  ) : nominationsOut(season) ? (
    `Picks lock ${fmt(dates.oscars)}`
  ) : (
    `Nominees ${fmt(dates.nominations)}`
  );

  const SEASONAL: Game[] = [
    { href: "/arcade/monthly", icon: CalendarRange, title: "Monthly Challenge", line: "Run a studio on $100,000.", status: monthLabel(openMonth()) },
    { href: "/arcade/box-office", icon: Target, title: "Box Office Call", line: "Call each opening weekend.", status: "Every weekend" },
    { href: "/arcade/oscars", icon: Trophy, title: "Oscar Ballot", line: "Pick the winners, score live on Oscar night.", status: oscarStatus },
  ];

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-8">
      <header className="space-y-1">
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold">Arcade</h1>
        <p className="text-sm text-muted-foreground">Quick movie games between matchups. Dailies keep your streak going.</p>
      </header>
      <Section title="Daily" games={DAILIES} />
      <Section title="Seasonal" games={SEASONAL} />
    </main>
  );
}

function Section({ title, games }: { title: string; games: Game[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{title}</h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {games.map(({ href, icon: Icon, title: name, line, daily, status }) => (
          <Link key={href} href={href} className="group flex flex-col gap-2 rounded-2xl border bg-card p-3.5 transition hover:border-primary/60">
            <Icon className="size-5 text-primary" aria-hidden />
            <div className="space-y-0.5">
              <p className="font-semibold leading-tight">{name}</p>
              <p className="text-xs leading-snug text-muted-foreground">{line}</p>
            </div>
            <p className="mt-auto pt-1 text-[11px] font-medium text-muted-foreground">
              {daily ? <PlayedChip game={daily} fallback="Play today's" /> : status}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
