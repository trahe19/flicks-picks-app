import type { Metadata } from "next";
import Link from "next/link";
import { CalendarRange, Crown, Gamepad2, Target, Trophy } from "lucide-react";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { DailyStreakCard } from "@/components/arcade/DailyStreakCard";
import { monthLabel, openMonth } from "@/utils/challenge";

export const metadata: Metadata = { title: "Arcade" };

const GAMES = [
  {
    href: "/arcade/monthly",
    icon: CalendarRange,
    title: "Monthly Challenge",
    body: () => `${monthLabel(openMonth())}: $100,000 for 3 movies, 2 actors and a director. Beat your friends and everyone else.`,
  },
  { href: "/arcade/box-office", icon: Target, title: "Box Office Call", body: () => "Call the opening weekend for upcoming releases. Your accuracy builds over time." },
  { href: "/arcade/oscars", icon: Trophy, title: "Oscar Ballot", body: () => "Pick the winner in every Oscar category before the show." },
  { href: "/arcade/greats", icon: Crown, title: "All-Time Greats", body: () => "The best movies, actors and directors ever, ranked. Settle the debate." },
];

/** Every game in one place. */
export default function ArcadeHub() {
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <ArcadeTabs active="all" />
      <header className="space-y-1 text-center">
        <h1 className="flex items-center justify-center gap-2 text-4xl font-black tracking-tight">
          <Gamepad2 className="size-8 text-primary" /> Arcade
        </h1>
        <p className="text-muted-foreground">Quick movie games between release days. Free, and your progress saves.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <DailyStreakCard className="md:row-span-2" />
        {GAMES.map(({ href, icon: Icon, title, body }) => (
          <Link key={href} href={href} className="group flex items-start gap-3 rounded-2xl bg-card p-5 ring-1 ring-white/8 transition hover:ring-primary/60">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="font-semibold group-hover:underline">{title}</p>
              <p className="text-sm text-muted-foreground">{body()}</p>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
