import Link from "next/link";
import { Film, Trophy, Users, TrendingUp, Star, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";

const FEATURES = [
  { icon: Film,       title: "Draft Movies",       desc: "Pick from the season's upcoming releases before anyone else." },
  { icon: Trophy,     title: "Monthly Matchups",    desc: "Head-to-head showdowns every month. Box office decides the winner." },
  { icon: Users,      title: "Guilds",              desc: "Form your inner circle of critics. Invite friends, build rivalries." },
  { icon: TrendingUp, title: "Live Scoring",        desc: "Track box office, awards, and ratings in real time." },
  { icon: Star,       title: "Awards Count",        desc: "Oscars, Golden Globes — every win is points." },
  { icon: Calendar,   title: "April–March Season",  desc: "Twelve months of matchups. One champion standing." },
];

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 font-bold text-lg">
            <Film className="size-5 text-primary" />
            Flicks Picks
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/login">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden flex-1">
        <div className="bg-cinema absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 sm:py-32 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary mb-8">
            <Star className="size-3" />
            Season 2026 — Now drafting
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-foreground leading-tight">
            Fantasy Football.<br />
            <span className="text-primary">For movies.</span>
          </h1>

          <p className="mt-6 max-w-xl mx-auto text-lg text-muted-foreground leading-relaxed">
            Draft movies, build your roster, and compete with your guild on box office,
            awards, and critic scores. Every release date is a game day.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button size="lg" asChild className="px-8">
              <Link href="/login">Start Drafting Free</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="#how-it-works">How it works</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="how-it-works" className="bg-card py-20 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-2xl font-bold text-center mb-12">Everything a fantasy league needs — for film fans</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-xl border p-5 hover:border-primary/40 transition-colors">
                <div className="flex items-center gap-3 mb-3">
                  <div className="rounded-lg bg-primary/10 p-2">
                    <Icon className="size-5 text-primary" />
                  </div>
                  <h3 className="font-semibold">{title}</h3>
                </div>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-4 text-center">
        <h2 className="text-2xl font-bold mb-4">Ready to prove your cinematic instincts?</h2>
        <Button size="lg" asChild>
          <Link href="/login">Create your account</Link>
        </Button>
      </section>

      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Flicks Picks. For entertainment purposes only.
      </footer>
    </div>
  );
}
