import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BONUSES } from "@/utils/scoring-rules";
import { Courier_Prime } from "next/font/google";

// Typewriter face for the screenplay look.
const courier = Courier_Prime({ weight: ["400", "700"], subsets: ["latin"], display: "swap" });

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
    body: "Every month, April–December, you go head to head with one guild-mate, and the higher score wins. Release dates move, so roll with the punches like injuries in any fantasy league.",
  },
  {
    title: "5. Work the Vault and make trades",
    body: "The Vault holds every movie nobody owns that hasn't opened yet. Everyone gets $100 Vault Bucks a season to bid blind. Bids settle every Wednesday: the highest bid wins, ties go to the critic lower in the standings, and you only pay if you win. Trades: open All Teams in your guild and tap Trade on a team. Movies, actors, directors and Vault Bucks can all be traded. Once both sides agree, it goes through after 24 hours unless the commissioner vetoes it.",
  },
  {
    title: "6. Playoffs: awards season",
    body: "The best records after December play for the Flicks Cup. Guilds of 8 or more: the top 4 make it, #1 and #2 get byes, #3 plays #4 in the Golden Globes round, and the winner joins them in a three-way Awards Night final. Guilds of 3 to 7: the top 3 make it, #1 gets a bye, and the Globes winner faces #1 on Awards Night. The bottom two play for the Razzie. Only movies that started in their release month count, plus your actors and directors.",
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
  { label: "Awards Night final", detail: "Oscar nominations and wins, with the biggest prize for Best Picture." },
];

/** Script formatting: scene headings in caps, action lines, a centered title page. */
function Scene({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[15px] font-bold uppercase tracking-wide">{heading}</h2>
      {children}
    </section>
  );
}

export default function HowToPlayPage() {
  return (
    <main className="mx-auto max-w-3xl px-3 py-10 sm:py-16">
      {/* A sheet of script paper on the dark site */}
      <article
        className={`${courier.className} rounded-sm bg-[#f4efe2] px-6 py-10 text-[15px] leading-relaxed text-[#1d1b17] shadow-[0_30px_80px_rgba(0,0,0,0.55)] sm:px-16 sm:py-16`}
      >
        <header className="flex min-h-[40vh] flex-col items-center justify-center gap-3 border-b border-dashed border-black/20 pb-12 text-center">
          <h1 className="text-2xl font-bold uppercase tracking-[0.15em] underline underline-offset-8 sm:text-3xl">How to Play</h1>
          <p>Written by</p>
          <p className="font-bold">FlicksPicks</p>
          <p className="mt-6 max-w-md text-sm text-black/60">The fantasy movie league. Here&apos;s everything you need to know.</p>
        </header>

        <div className="space-y-9 pt-12">
          <p className="text-sm font-bold uppercase">Fade in:</p>
          {STEPS.map((st) => (
            <Scene key={st.title} heading={st.title}>
              <p>{st.body}</p>
            </Scene>
          ))}

          <Scene heading="Scoring">
            <p>
              Your starters score in the month they <strong>release</strong>, using their first 4 weeks in theaters. There
              are no caps. A cheap horror breakout can rival a superhero movie, and a big-budget bomb can score negative.
            </p>
            <dl className="space-y-3 pt-2">
              {SCORING.map((row) => (
                <div key={row.label} className="sm:pl-24">
                  <dt className="font-bold uppercase sm:text-center">{row.label}</dt>
                  <dd className="sm:px-10">{row.detail}</dd>
                </div>
              ))}
            </dl>
            <p className="pt-2 text-sm text-black/65">
              Scores update every day. Box office is reported late, so a movie&apos;s numbers lock a week after its 4 weeks end.
              A movie locks when it hits theaters: it can&apos;t be benched, dropped, or traded until its month is final, about
              5 weeks after the month ends.
            </p>
          </Scene>

          <Scene heading="Playoff scoring">
            <dl className="space-y-3">
              {PLAYOFF_SCORING.map((row) => (
                <div key={row.label} className="sm:pl-24">
                  <dt className="font-bold uppercase sm:text-center">{row.label}</dt>
                  <dd className="sm:px-10">{row.detail}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-black/65">Ties go to the higher seed. Streaming-only releases aren&apos;t part of the game.</p>
          </Scene>

          <Scene heading="Draft strategy tips">
            <ul className="list-['–_'] space-y-1 pl-5">
              <li>Cover every month. An empty month is an automatic zero.</li>
              <li>Cheap movies that overperform (horror especially) are profit gold, and can earn Sleeper Hit and Indie Darling bonuses.</li>
              <li>Start a few fall prestige movies. They&apos;re your playoff ammo.</li>
              <li>Save some Vault Bucks for when release dates shuffle.</li>
            </ul>
          </Scene>

          <p className="text-right text-sm font-bold uppercase">Cut to:</p>
        </div>
      </article>

      <div className="pt-10 text-center">
        <Button asChild size="lg">
          <Link href="/login">Start playing</Link>
        </Button>
      </div>
    </main>
  );
}
