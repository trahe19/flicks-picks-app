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
    body: "The guild owner runs a live snake draft from this season's upcoming theatrical releases. Once a movie is taken, it's gone. You draft one movie for every month left in the season, plus 3 bench spots (15 picks if you start in April, 7 in December). If your pick clock runs out, you get the most anticipated movie left.",
  },
  {
    title: "3. Set your monthly lineup",
    body: "A movie plays in the month it releases. Each month, up to 3 of your movies from that month start and score. The rest sit on your bench. Stack a big month if you like, but a month with none of your movies scores zero. Choose your starters any time before a movie hits theaters. If you don't choose, your most anticipated movies start for you.",
  },
  {
    title: "4. Play monthly matchups",
    body: "Every month you go head to head against one guild-mate, and the higher score wins. With an odd number of players, one person sits out each month (no win or loss).",
  },
  {
    title: "5. Work the Vault and make trades",
    body: "The Vault holds every season movie nobody owns. Add one any time, dropping a movie if your roster is full. A dropped movie goes on waivers until Wednesday: anyone can put in a claim, and the critic lowest in the standings wins it. After that, it's first come, first served. You can also trade movies with other critics. Once a trade is accepted, it goes through after 24 hours unless the guild owner vetoes it.",
  },
  {
    title: "6. Win the season",
    body: "Seasons run April through March. Join late and you play the months that are left. The best win–loss record at the end is champion, and total points break ties.",
  },
];

const SCORING = [
  { label: "Box office", points: "1 pt per $10M", detail: "What a starter earns in its first 4 weeks in theaters. A $250M run = 25 pts." },
  { label: "Reviews", points: "Up to 10 pts", detail: "A starter's average review score out of 10 (Rotten Tomatoes, Metacritic, IMDb)." },
  { label: "Awards", points: "½ pt per win", detail: "Every award win in a month, for any of your movies that started in its release month. That includes festivals, guilds, the Golden Globes, and the Oscars. Movies picked up after release join your bench." },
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
          Your starters score in the month they <strong className="text-foreground">release</strong>, using their first
          4 weeks in theaters. Blockbusters rack up box office, and critics&apos; darlings cash in on reviews and awards season.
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
          Scores update every day, so you can watch your matchup live. A movie locks when it hits theaters: it can&apos;t be
          benched, dropped, or traded until its month is final, 4 weeks after the month ends.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Draft strategy tips</h2>
        <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
          <li>Cover every month. An empty month is an automatic zero.</li>
          <li>Use your 3 bench spots to back up the months you&apos;re most worried about.</li>
          <li>Summer and holiday tentpoles win box office months. Fall prestige films pay off again in awards season (Jan–Mar).</li>
          <li>Check the Vault after big release weekends. Other critics drop movies all season.</li>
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
