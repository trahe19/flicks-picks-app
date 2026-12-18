import type { Metadata } from "next";
import Link from "next/link";
import { Quote, Trophy, TrendingDown, TrendingUp, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/Logo";
import { CriticCard } from "@/components/about/CriticCard";
import Image from "next/image";
import { ARCHIVE, CELEBRATION, HALL_OF_FAME, HOUSE_RULES, MISSION, OG_CRITICS, STORY, THANKS, YEAR_ONE } from "@/content/about";

export const metadata: Metadata = {
  title: "About",
  description: "Who we are and how FlicksPicks started: four roommates, a Google Sheet and a lot of box office trash talk.",
};

export default function AboutPage() {
  return (
    <main className="pb-20">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-white/8">
        <div className="bg-cinema absolute inset-0" />
        <div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 py-16 text-center sm:py-20">
          <Logo variant="stacked" width={340} glow animate priority className="w-full max-w-[340px]" />
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight sm:text-5xl">What is FlicksPicks?</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
            Fantasy football for movie lovers, built by friends who have been drafting movies against each other since 2023.
          </p>
        </div>
      </section>

      {/* ── Story ────────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-16">
        <h2 className="mb-8 text-2xl font-bold">Our story</h2>
        <ol className="relative space-y-8 border-l border-white/10 pl-8">
          {STORY.map((s, i) => (
            <li key={s.heading} className="relative">
              <span
                className="absolute -left-[41px] flex size-6 items-center justify-center rounded-full text-xs font-bold"
                style={{ background: "var(--neon-cyan)", color: "oklch(0.06 0 0)" }}
              >
                {i + 1}
              </span>
              <h3 className="font-semibold">{s.heading}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Mission ──────────────────────────────────────────────────────── */}
      <section className="px-4">
        <figure className="glass-card neon-edge-cyan mx-auto max-w-3xl rounded-2xl px-8 py-10 text-center">
          <Quote className="mx-auto size-8" style={{ color: "var(--neon-cyan)" }} />
          <blockquote className="mt-4 text-xl font-semibold leading-snug sm:text-2xl">“{MISSION}”</blockquote>
          <figcaption className="mt-3 text-sm text-muted-foreground">Our mission</figcaption>
        </figure>
      </section>

      {/* ── OG Critics ───────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-16">
        <h2 className="text-2xl font-bold">The OG Critics</h2>
        <p className="mt-2 text-muted-foreground">The four founders, and the original league.</p>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {OG_CRITICS.map((c, i) => <CriticCard key={c.name} critic={c} index={i} />)}
        </div>
        <p className="mt-8 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <Heart className="size-4" style={{ color: "var(--neon-magenta)" }} />
          With help from {THANKS.join(", ")}.
        </p>
      </section>

      {/* ── Hall of Fame ─────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4">
        <h2 className="text-2xl font-bold">Hall of Fame</h2>
        <p className="mt-2 text-muted-foreground">From the original league sheet. Scores are total profit across each roster.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {HALL_OF_FAME.map((h) => (
            <div key={h.season} className="glass-card rounded-xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h.season} season</p>
              <p className="mt-3 flex items-center gap-2 text-lg font-bold">
                <Trophy className="size-5" style={{ color: "var(--neon-gold)" }} /> {h.champion}
                <span className="text-sm font-normal text-muted-foreground">{h.score}</span>
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex items-start gap-2">
                  <TrendingUp className="mt-0.5 size-4 shrink-0" style={{ color: "var(--neon-cyan)" }} />
                  <div><dt className="text-xs text-muted-foreground">Most profitable</dt><dd>{h.bestMovie} · {h.bestProfit}</dd></div>
                </div>
                <div className="flex items-start gap-2">
                  <TrendingDown className="mt-0.5 size-4 shrink-0" style={{ color: "var(--neon-magenta)" }} />
                  <div><dt className="text-xs text-muted-foreground">Biggest bust</dt><dd>{h.bust} · {h.bustLoss}</dd></div>
                </div>
                <div className="pt-1 text-xs text-muted-foreground">Last place: {h.last} ({h.lastScore})</div>
              </dl>
            </div>
          ))}
        </div>
      </section>

      {/* ── Before the app: the archive ──────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pt-16">
        <h2 className="text-2xl font-bold">Before the app</h2>
        <p className="mt-2 text-muted-foreground">
          We ran it ourselves for three seasons: a notes app, then a spreadsheet that got more serious every year. No app, just bragging rights.
        </p>
        <div className="mt-8 grid gap-6 md:grid-cols-[1fr_1.3fr]">
          <figure className="glass-card overflow-hidden rounded-xl">
            <Image src={CELEBRATION.src} alt={CELEBRATION.alt} width={CELEBRATION.width} height={CELEBRATION.height}
              className="h-full max-h-[560px] w-full object-cover" sizes="(min-width: 768px) 420px, 100vw" />
            <figcaption className="px-4 py-3 text-sm text-muted-foreground">{CELEBRATION.caption}</figcaption>
          </figure>
          <div className="grid gap-6">
            {ARCHIVE.slice(0, 2).map((a) => (
              <figure key={a.src} className="glass-card overflow-hidden rounded-xl">
                <Image src={a.src} alt={a.alt} width={a.width} height={a.height} className="max-h-64 w-full bg-white object-cover object-top"
                  sizes="(min-width: 768px) 560px, 100vw" />
                <figcaption className="px-4 py-3 text-sm text-muted-foreground">{a.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {ARCHIVE.slice(2).map((a) => (
            <figure key={a.src} className="glass-card overflow-hidden rounded-xl">
              <Image src={a.src} alt={a.alt} width={a.width} height={a.height} className="max-h-72 w-full bg-white object-cover object-top"
                sizes="(min-width: 768px) 480px, 100vw" />
              <figcaption className="px-4 py-3 text-sm text-muted-foreground">{a.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ── Where it started: Year 1 sheet ───────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-16">
        <h2 className="text-2xl font-bold">Where it started: the Year 1 sheet</h2>
        <p className="mt-2 text-muted-foreground">Five movies each, scored on 30-day box office minus budget. Here’s how the first season shook out.</p>
        <div className="mt-6 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/[0.04] text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="px-4 py-3">Critic</th><th className="px-4 py-3">Slate</th><th className="px-4 py-3 text-right">Profit</th></tr>
            </thead>
            <tbody>
              {YEAR_ONE.map((r, i) => (
                <tr key={r.critic} className="border-t border-white/8 align-top">
                  <td className="px-4 py-3 font-semibold">
                    {i === 0 && <Trophy className="mr-1.5 inline size-4" style={{ color: "var(--neon-gold)" }} />}
                    {r.critic}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{r.movies.join(" · ")}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{r.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="mt-12 text-lg font-semibold">The original house rules</h3>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {HOUSE_RULES.map((rule) => (
            <li key={rule} className="rounded-lg border border-white/8 bg-white/[0.02] px-4 py-3 text-sm text-muted-foreground">{rule}</li>
          ))}
        </ul>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section className="px-4 text-center">
        <h2 className="text-2xl font-bold">Start your own league</h2>
        <p className="mt-2 text-muted-foreground">Bring your friends. We’ll keep the spreadsheet.</p>
        <Button size="lg" asChild
          className="mt-6 cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold">
          <Link href="/login">Start Drafting Free</Link>
        </Button>
      </section>
    </main>
  );
}
