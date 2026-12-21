import Link from "next/link";
import { Film, Trophy, Users, TrendingUp, Star, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilmStrip } from "@/components/hero/FilmStrip";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";
import { FeatureVideo } from "@/components/hero/FeatureVideo";
import { Logo } from "@/components/brand/Logo";
import { currentSeasonYear } from "@/utils/season";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";


const FEATURES = [
  { icon: Users,      title: "1. Start a guild",     desc: "A guild is your private league. Create one and send your friends the invite code." },
  { icon: Film,       title: "2. Draft movies",      desc: "Take turns picking April–December theatrical releases in a live snake draft." },
  { icon: Trophy,     title: "3. Monthly matchups",  desc: "Start up to 3 movies a month and face one guild-mate head to head." },
  { icon: TrendingUp, title: "Box office + profit",  desc: "Points for every dollar a starter earns in its first 4 weeks, plus a bonus for beating its budget." },
  { icon: Star,       title: "Critics + audience",   desc: "Great reviews score big, and bombs can go negative." },
  { icon: Calendar,   title: "Oscar playoffs",       desc: "The top teams battle through the Golden Globes to Oscar Night for the Flicks Cup." },
];

export default async function LandingPage() {
  // Signed in? Home is your guilds and games, not the sales pitch.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");

  return (
    <>
      {/* ── Hero: what it is + one clear next step, with the video beside it ── */}
      <section className="relative flex-1 overflow-hidden">
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pb-10 pt-12 sm:px-6 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:pt-20">
          <div className="text-center lg:text-left">
            <p className="text-sm font-medium text-primary">Season {currentSeasonYear()} is drafting now</p>
            <h1 className="mt-3 text-5xl font-semibold leading-[1.02] sm:text-6xl lg:text-7xl">
              Fantasy football, but you draft <em className="text-primary">movies</em>.
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground lg:mx-0">
              Start a guild (your private league) with friends, draft this year&apos;s releases, and win your matchup every
              month on box office, reviews and awards.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <Button size="lg" asChild className="h-12 px-7 text-base font-semibold">
                <Link href="/guilds/new">Start a free guild</Link>
              </Button>
              <Button size="lg" variant="ghost" asChild className="h-12 px-5 text-base text-muted-foreground hover:text-foreground">
                <Link href="#how-it-works">How it works</Link>
              </Button>
            </div>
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
          <p className="mt-3 max-w-xl text-lg text-muted-foreground">If you&apos;ve played fantasy football, you already know how to play.</p>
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
