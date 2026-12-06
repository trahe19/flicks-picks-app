import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "How to Play" };

const STEPS = [
  {
    title: "1. Start or join a guild",
    body: "A guild is your private league. Create one and share its invite code, or enter a friend's code. You can be in up to 2 guilds.",
  },
  {
    title: "2. Draft your movies",
    body: "The guild owner schedules a live snake draft. Everyone takes turns picking from this season's upcoming theatrical releases — once a movie is taken, it's gone. Each pick has a clock; if it runs out, you're auto-assigned the most anticipated movie left.",
  },
  {
    title: "3. Play monthly matchups",
    body: "Every month you go head to head against one guild-mate. Whoever's movies earn more points that month wins. With an odd number of players, one person sits out each month (no win or loss).",
  },
  {
    title: "4. Win the season",
    body: "Seasons run April through March. The best win–loss record at the end of March is champion (total points breaks ties).",
  },
];

const SCORING = [
  { label: "Box office", points: "1 pt per $10M", detail: "Counted for money earned during the month. A $250M month = 25 pts." },
  { label: "Reviews", points: "Up to 10 pts", detail: "The movie's average review score out of 10 (Rotten Tomatoes, Metacritic, IMDb). Counted once, in the month the reviews land." },
  { label: "Awards", points: "½ pt per win", detail: "Every award win the movie picks up that month — festivals, guilds, Golden Globes, Oscars." },
];

export default function HowToPlayPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 space-y-12">
      <header className="space-y-3 text-center">
        <h1 className="text-3xl font-bold">How to Play</h1>
        <p className="text-muted-foreground">Fantasy football, but you draft movies. Here&apos;s everything you need to know.</p>
      </header>

      <section className="space-y-4">
        {STEPS.map((s) => (
          <div key={s.title} className="glass-card rounded-xl p-5">
            <h2 className="font-semibold">{s.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Scoring</h2>
        <p className="text-sm text-muted-foreground">
          Every movie on your roster scores what it earns <strong className="text-foreground">during that month</strong>.
          Blockbusters rack up box office; critics&apos; darlings cash in on reviews and awards season.
        </p>
        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <tbody>
              {SCORING.map((row) => (
                <tr key={row.label} className="border-b last:border-0">
                  <td className="px-4 py-3 font-medium align-top w-28">{row.label}</td>
                  <td className="px-4 py-3 font-semibold text-primary align-top whitespace-nowrap">{row.points}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Scores update every day, so you can watch your matchup live. A month locks in on the 1st of the next month.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Draft strategy tips</h2>
        <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
          <li>Spread your release dates — a movie only scores big in the months it&apos;s in theaters.</li>
          <li>Summer and holiday tentpoles win box office months; fall prestige films own awards season (Jan–Mar).</li>
          <li>Well-reviewed movies are a guaranteed bump in their release month.</li>
        </ul>
      </section>

      <div className="text-center">
        <Button asChild size="lg">
          <Link href="/login">Start playing</Link>
        </Button>
      </div>
    </main>
  );
}
