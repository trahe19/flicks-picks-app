import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BONUSES } from "@/utils/scoring-rules";

export const metadata: Metadata = { title: "How to Play" };

const STEPS = [
  {
    title: "1. Start or join a guild",
    body: "A guild is your private league. Create one and share its invite code, or enter a friend's code. You can be in up to 2 guilds.",
  },
  {
    title: "2. Draft your movies",
    body: "A season covers movies released in theaters April through December. The guild owner runs a live snake draft. You draft one movie for each month left plus 3 bench spots (12 picks for a full season). If your pick clock runs out, you get the most anticipated movie left.",
  },
  {
    title: "3. Set your monthly lineup",
    body: "A movie plays in the month it releases. Each month, up to 3 of your movies from that month start and score. The rest sit on your bench. A month with none of your movies scores zero. Pick your starters before a movie hits theaters. If you don't, your most anticipated movies start.",
  },
  {
    title: "Bonus: draft actors & directors",
    body: "You also draft a few actors and directors (3 of each by default). Each month you get an actor slot and a director slot. Talent scores a share of their movie's points in the month it releases: leads and directors earn the biggest share, co-leads a smaller one, bonuses and bombs included. Supporting roles and cameos don't score. Pick who fills each slot before their movie opens. If you don't, your most anticipated person starts. Commissioners can change the numbers or turn talent off.",
  },
  {
    title: "4. Win your monthly matchups",
    body: "Every month, April–December, you go head to head with one guild-mate, and the higher score wins. Release dates move, so roll with the punches like injuries in fantasy football.",
  },
  {
    title: "5. Work the Vault and make trades",
    body: "The Vault holds every movie nobody owns that hasn't opened yet. Everyone gets $100 Vault Bucks a season to bid blind. Bids settle every Wednesday: the highest bid wins, ties go to the critic lower in the standings, and you only pay if you win. Trades: open All Teams in your guild and tap Trade on a team. Movies, actors, directors and Vault Bucks can all be traded. Once both sides agree, it goes through after 24 hours unless the commissioner vetoes it.",
  },
  {
    title: "6. Playoffs: awards season",
    body: "The best records after December play for the Flicks Cup. Guilds of 8 or more: the top 4 make it, #1 and #2 get byes, #3 plays #4 in the Golden Globes round, and the winner joins them in a three-way Oscar Night final. Guilds of 3 to 7: the top 3 make it, #1 gets a bye, and the Globes winner faces #1 on Oscar Night. The bottom two play for the Razzie. Only movies that started in their release month count, plus your actors and directors.",
  },
];

const SCORING = [
  { label: "Box office", detail: "What a starter earns at the US box office in its first 4 weeks." },
  { label: "Profit", detail: "How it does against its budget. Big hits on small budgets shine; expensive bombs go negative." },
  { label: "Critics", detail: "Rotten Tomatoes and Metacritic. Raves add points, pans take them away." },
  { label: "Audience", detail: "IMDb audience rating. Crowd favorites add points, duds subtract." },
  { label: "Bonuses", detail: BONUSES.map((b) => b.label).join(", ") + "." },
];

const PLAYOFF_SCORING = [
  { label: "Golden Globes round", detail: "Nominations and wins from your starters' movies, actors and directors. Wins count a lot more." },
  { label: "Oscar Night final", detail: "Oscar nominations and wins, with the biggest prize for Best Picture." },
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
          4 weeks in theaters. There are no caps. A cheap horror breakout can rival a superhero movie, and a big-budget bomb
          can score negative.
        </p>
        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <tbody>
              {SCORING.map((row) => (
                <tr key={row.label} className="border-b last:border-0">
                  <td className="px-4 py-3 font-medium align-top w-32">{row.label}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Scores update every day. Box office is reported late, so a movie&apos;s numbers lock a week after its 4 weeks end. A
          movie locks when it hits theaters: it can&apos;t be benched, dropped, or traded until its month is final, about 5
          weeks after the month ends.
        </p>
        <h3 className="pt-2 font-semibold">Playoff scoring</h3>
        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <tbody>
              {PLAYOFF_SCORING.map((row) => (
                <tr key={row.label} className="border-b last:border-0">
                  <td className="px-4 py-3 font-medium align-top w-44">{row.label}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Ties go to the higher seed. Streaming-only releases aren&apos;t part of the game.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Draft strategy tips</h2>
        <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
          <li>Cover every month. An empty month is an automatic zero.</li>
          <li>Cheap movies that overperform (horror especially) are profit gold, and can earn Sleeper Hit and Indie Darling bonuses.</li>
          <li>Start a few fall prestige movies. They&apos;re your playoff ammo.</li>
          <li>Save some Vault Bucks for when release dates shuffle.</li>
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
