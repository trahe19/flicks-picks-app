import Link from "next/link";
import { Film, Trophy, Users, TrendingUp, Star, Calendar, Popcorn, Gamepad2, Crown, UserRound, Swords, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilmStrip } from "@/components/hero/FilmStrip";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";
import { FeatureVideo } from "@/components/hero/FeatureVideo";
import { Logo } from "@/components/brand/Logo";
import { currentSeasonYear } from "@/utils/season";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { TheaterLanding } from "@/components/theater/TheaterLanding";


const FEATURES = [
  { icon: Users,      title: "1. Start a guild",     desc: "A guild is your private league. Create one and send your friends the invite code." },
  { icon: Film,       title: "2. Draft movies",      desc: "Take turns picking April–December theatrical releases in a live snake draft." },
  { icon: Trophy,     title: "3. Monthly matchups",  desc: "Start up to 3 movies a month and face one guild-mate head to head." },
  { icon: TrendingUp, title: "Box office + profit",  desc: "Points for every dollar a starter earns in its first 4 weeks, plus a bonus for beating its budget." },
  { icon: Star,       title: "Critics + audience",   desc: "Great reviews score big, and bombs can go negative." },
  { icon: Calendar,   title: "Awards-season playoffs",       desc: "The top teams meet in the playoffs, from the Golden Globes to Awards Night, for the Flicks Cup." },
];

/** Everything beyond the fantasy league, for people deciding whether to sign up. */
const MORE = [
  {
    icon: Popcorn,
    title: "The Lobby",
    desc: "Rate and review every movie you watch on a 1–10 scale. Follow friends, like and comment on their takes, and share your Arcade scores.",
    href: "/lobby",
    color: "#ff8a3d",
  },
  {
    icon: Gamepad2,
    title: "The Arcade",
    desc: "Daily games between release days: the GOAT Draft, the Movie Quiz, the $100K Monthly Challenge and Box Office Call. Same daily puzzle for everyone.",
    href: "/arcade",
    color: "#ff4fa3",
  },
  {
    icon: Film,
    title: "Every movie, ranked",
    desc: "Browse every movie ever made by year and genre, see what's coming to theaters, and check who scored the most each year.",
    href: "/top",
    color: "#3ee6c1",
  },
  {
    icon: Crown,
    title: "The FlicksPicks 100",
    desc: "The greatest movies, directors and stars of all time, ranked the FlicksPicks way. Settle the debate.",
    href: "/greats",
    color: "#e2e8f0",
  },
  {
    icon: Swords,
    title: "Draft prep",
    desc: "Free mock drafts with grades, monthly projections and start-or-sit picks, and a season simulator to practice before the real thing.",
    href: "/mock-draft",
    color: "#f5b942",
  },
  {
    icon: UserRound,
    title: "Your profile",
    desc: "Top Four favorites, a trophy case of Flicks Cups (and Razzies), Arcade stats, and your year in movies with FlicksPicks Wrapped.",
    href: "/login",
    color: "#7aa2ff",
  },
];

export default async function LandingPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  // Signed in? Home is your guilds and games, not the sales pitch.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");

  // TEST: the new "theater" look is the default on this branch; ?look=classic shows the current page.
  const { look } = await searchParams;
  if (look !== "classic") return <TheaterLanding />;

  return (
    <>
      {/* ── Hero: what it is + one clear next step, with the video beside it ── */}
      <section className="relative flex-1 overflow-hidden">
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pb-10 pt-12 sm:px-6 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:pt-20">
          <div className="text-center lg:text-left">
            <p className="text-sm font-medium text-primary">Season {currentSeasonYear()} is drafting now</p>
            <h1 className="mt-3 text-5xl font-semibold leading-[1.02] sm:text-6xl lg:text-7xl">
              The <em className="text-primary">fantasy movie</em> league.
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground lg:mx-0">
              Start a guild (your private league) with friends, draft this year&apos;s releases, and win your matchup every
              month on box office, reviews and awards.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <Button size="lg" asChild className="h-12 px-7 text-base font-semibold">
                <Link href="/login?mode=signup">Create a free account</Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="h-12 px-7 text-base font-semibold">
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Ready to play? <Link href="/guilds/new" className="font-medium text-primary hover:underline">Start a guild</Link> ·{" "}
              <Link href="#how-it-works" className="hover:text-foreground hover:underline">How it works</Link>
            </p>
            <div className="mt-6 flex flex-col items-center gap-2 lg:items-start">
              <p className="text-xs text-muted-foreground">Got an invite from a friend?</p>
              <JoinCodeForm />
            </div>
          </div>

          <div>
            <FeatureVideo compact />
            <Logo variant="stacked" width={300} glow animate className="mx-auto -mt-4 block" />
          </div>
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pb-12 sm:px-6">
          <FilmStrip />
        </div>
      </section>

      {/* ── How a season works ──────────────────────────────────────────────── */}
      <section id="how-it-works" className="border-t border-white/8 bg-background px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 className="font-[family-name:var(--font-display)] text-4xl font-semibold sm:text-5xl">How a season works</h2>
          <p className="mt-3 max-w-xl text-lg text-muted-foreground">Draft, set lineups, make trades, chase the Flicks Cup. Easy to learn, hard to master.</p>
          <ol className="mt-12 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, desc }, i) => (
              <li key={title} className="border-t border-white/10 pt-6">
                <div className="flex items-center gap-3">
                  <span className="font-[family-name:var(--font-display)] text-3xl text-primary">{String(i + 1).padStart(2, "0")}</span>
                  <Icon className="size-5 text-muted-foreground" />
                </div>
                <h3 className="mt-4 text-xl font-semibold">{title.replace(/^\d\.\s*/, "")}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{desc}</p>
              </li>
            ))}
          </ol>
          {/* ── Beyond the league ── */}
          <div className="mt-24">
            <h2 className="font-[family-name:var(--font-display)] text-4xl font-semibold sm:text-5xl">More than a fantasy league</h2>
            <p className="mt-3 max-w-xl text-lg text-muted-foreground">Something to play, rate or argue about every day of the year, even in the off-season.</p>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MORE.map(({ icon: Icon, title, desc, href, color }) => (
                <li key={title}>
                  <Link
                    href={href}
                    className="group flex h-full flex-col rounded-2xl bg-card p-6 ring-1 ring-white/8 transition hover:-translate-y-0.5 hover:ring-white/20"
                    style={{ boxShadow: `inset 0 2px 0 ${color}` }}
                  >
                    <Icon className="size-7" style={{ color }} />
                    <h3 className="mt-4 flex items-center gap-1.5 text-xl font-semibold">
                      {title} <ArrowUpRight className="size-4 opacity-0 transition group-hover:opacity-70" />
                    </h3>
                    <p className="mt-2 flex-1 leading-relaxed text-muted-foreground">{desc}</p>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-muted-foreground">
              Free to play. <Link href="/premium" className="text-primary underline underline-offset-4">Premium</Link> adds more guilds, deeper analysis and unlimited practice.
            </p>
          </div>

          <div className="mt-16 flex flex-col items-start gap-4 rounded-3xl bg-card p-8 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-[family-name:var(--font-display)] text-3xl font-semibold">Your friends are already arguing about movies.</p>
              <p className="mt-1 text-muted-foreground">Make it official. Guilds are free.</p>
            </div>
            <Button size="lg" asChild className="h-12 shrink-0 px-7 text-base font-semibold">
              <Link href="/guilds/new">Start a free guild</Link>
            </Button>
          </div>
          <p className="mt-8 text-sm">
            <Link href="/how-to-play" className="text-primary underline underline-offset-4">Read the full rules</Link>
          </p>
        </div>
      </section>
    </>
  );
}
