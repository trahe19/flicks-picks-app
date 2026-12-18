import Link from "next/link";
import { Film, Trophy, Users, TrendingUp, Star, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilmStrip } from "@/components/hero/FilmStrip";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";
import { FeatureVideo } from "@/components/hero/FeatureVideo";
import { Logo } from "@/components/brand/Logo";
import { currentSeasonYear } from "@/utils/season";

export const revalidate = 3600; // refresh the poster strip hourly

const FEATURES = [
  { icon: Users,      title: "1. Start a guild",     desc: "Create a private league and share your invite code with friends." },
  { icon: Film,       title: "2. Draft movies",      desc: "Take turns picking April–December theatrical releases in a live snake draft." },
  { icon: Trophy,     title: "3. Monthly matchups",  desc: "Start up to 3 movies a month and face one guild-mate head to head." },
  { icon: TrendingUp, title: "Box office + profit",  desc: "Points for every dollar a starter earns in its first 4 weeks, plus a bonus for beating its budget." },
  { icon: Star,       title: "Critics + audience",   desc: "Great reviews score big, and bombs can go negative." },
  { icon: Calendar,   title: "Oscar playoffs",       desc: "The top 4 battle through the Golden Globes and Oscar nominations to Oscar Night." },
];

const NEON_CONFIG = [
  { edgeClass: "neon-edge-cyan",    neonVar: "var(--neon-cyan)"    },
  { edgeClass: "neon-edge-magenta", neonVar: "var(--neon-magenta)" },
  { edgeClass: "neon-edge-gold",    neonVar: "var(--neon-gold)"    },
] as const;

export default function LandingPage() {
  return (
    <>
      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden flex-1">

        {/* Layer 0: base cinema gradient */}
        <div className="bg-cinema absolute inset-0" />

        {/* Layer 1: subtle grid pattern */}
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(oklch(1 0 0 / 1%) 1px, transparent 1px), " +
              "linear-gradient(90deg, oklch(1 0 0 / 1%) 1px, transparent 1px)",
            backgroundSize: "100px 100px",
          }}
        />

        {/* Layer 2: atmospheric orbs */}
        <div aria-hidden className="absolute inset-0 pointer-events-none">
          {/* Primary blue bloom — wide, behind film strip */}
          <div
            className="absolute rounded-full"
            style={{
              top: "30%", left: "50%",
              transform: "translate(-50%, -50%)",
              width: 900, height: 520,
              background: "oklch(0.40 0.20 252 / 14%)",
              filter: "blur(120px)",
            }}
          />
          {/* Magenta — lower left */}
          <div
            className="absolute rounded-full"
            style={{
              bottom: "-5%", left: "6%",
              width: 480, height: 480,
              background: "oklch(0.50 0.24 318 / 9%)",
              filter: "blur(90px)",
            }}
          />
          {/* Gold — lower right */}
          <div
            className="absolute rounded-full"
            style={{
              bottom: "-5%", right: "6%",
              width: 480, height: 480,
              background: "oklch(0.70 0.20 68 / 8%)",
              filter: "blur(90px)",
            }}
          />
          {/* Deep teal center accent — focused on film strip area */}
          <div
            className="absolute rounded-full"
            style={{
              top: "55%", left: "50%",
              transform: "translate(-50%, -50%)",
              width: 600, height: 260,
              background: "oklch(0.55 0.24 200 / 10%)",
              filter: "blur(70px)",
            }}
          />
        </div>

        {/* Layer 3: vignette — edges dark, center open */}
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 90% 80% at 50% 42%, transparent 35%, oklch(0.06 0 0 / 75%) 100%)",
          }}
        />

        {/* Layer 4: content */}
        <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-8 sm:px-6 sm:pt-24 sm:pb-12 text-center">

          {/* Feature video — the first thing people see, the wordmark right under it */}
          <FeatureVideo compact />
          <Logo variant="stacked" width={420} glow animate className="mx-auto mb-10 block" />

          {/* Season badge */}
          <div
            className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium mb-8"
            style={{
              borderColor: "oklch(0.82 0.18 200 / 35%)",
              background:  "oklch(0.82 0.18 200 / 8%)",
              color:       "var(--neon-cyan)",
            }}
          >
            <Star className="size-3" />
            Season {currentSeasonYear()} · Now drafting
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-foreground leading-tight">
            Lights. Camera.<br />
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "linear-gradient(135deg, var(--neon-blue) 0%, var(--neon-cyan) 100%)" }}
            >
              Draft.
            </span>
          </h1>

          <p className="mt-6 max-w-xl mx-auto text-lg text-muted-foreground leading-relaxed">
            Draft movies, build your roster, and compete with your guild on box office,
            awards, and critic scores. Every release date is a game day.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-8">
            <Button
              size="lg"
              asChild
              className="cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold px-8"
            >
              <Link href="/login">Start Drafting Free</Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              asChild
              className="neon-outline-glow border-[oklch(0.82_0.18_200)] text-[oklch(0.82_0.18_200)] hover:bg-[oklch(0.82_0.18_200)]/8 hover:text-[oklch(0.82_0.18_200)]"
            >
              <Link href="#how-it-works">How it works</Link>
            </Button>
          </div>

          {/* Invite code entry for users joining a friend's guild */}
          <div className="flex flex-col items-center gap-2 mt-6 mb-12">
            <p className="text-xs text-muted-foreground">Have an invite code?</p>
            <JoinCodeForm />
          </div>

          {/* Film strip — cinematic centerpiece */}
          <FilmStrip />
        </div>
      </section>

      {/* ── Features ────────────────────────────────────────────────────────── */}
      <section id="how-it-works" className="bg-background py-20 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-12">
            Fantasy football rules — for movie fans
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, desc }, i) => {
              const { edgeClass, neonVar } = NEON_CONFIG[i % NEON_CONFIG.length];
              return (
                <div
                  key={title}
                  className={`glass-card rounded-xl p-7 transition-all duration-300 hover:scale-[1.02] ${edgeClass}`}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="rounded-lg bg-white/5 p-2.5">
                      <Icon className="size-6" style={{ color: neonVar }} />
                    </div>
                    <h3 className="text-xl font-semibold">{title}</h3>
                  </div>
                  <p className="text-base leading-relaxed text-muted-foreground">{desc}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-10 text-center text-base">
            <Link href="/how-to-play" className="text-primary underline underline-offset-4">Read the full rules →</Link>
          </p>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────────────────────────── */}
      <section className="py-16 px-4 text-center">
        <h2 className="text-2xl font-bold mb-4">Ready to prove your cinematic instincts?</h2>
        <Button
          size="lg"
          asChild
          className="cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold"
        >
          <Link href="/login">Create your account</Link>
        </Button>
      </section>
    </>
  );
}
