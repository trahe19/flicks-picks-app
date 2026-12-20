import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ARCHIVE, CELEBRATION, HALL_OF_FAME, HOUSE_RULES, LETTER, MISSION, OG_CRITICS, OG_IDEAS, OG_MOVES_2025, OG_OPENING_BETS_2025, OG_SEASONS, THANKS } from "@/content/about";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "About",
  description: "Who we are and how FlicksPicks started: four roommates, a Google Sheet and a lot of box office trash talk.",
};

/** Short and personal: a note from us, who we are, our champions, and the old sheets. */
export default function AboutPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 pb-20 pt-12 sm:pt-16">
      {/* A note from us */}
      <section className="grid items-center gap-8 sm:grid-cols-[1fr_220px]">
        <div>
          <p className="text-sm font-medium text-primary">About us</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Four friends and a spreadsheet</h1>
          <div className="mt-5 space-y-4 text-[17px] leading-relaxed text-muted-foreground">
            {LETTER.map((p, i) => (
              <p key={i} className={i === 0 ? "text-foreground" : undefined}>{p}</p>
            ))}
          </div>
        </div>
        <figure className="mx-auto w-full max-w-[220px] rotate-2 rounded-lg bg-white p-2 pb-8 shadow-2xl">
          <Image src={CELEBRATION.src} alt={CELEBRATION.alt} width={CELEBRATION.width} height={CELEBRATION.height}
            className="aspect-[3/4] w-full rounded-sm object-cover" sizes="220px" priority />
          <figcaption className="mt-2 text-center font-mono text-[11px] text-neutral-600">{CELEBRATION.caption}</figcaption>
        </figure>
      </section>

      {/* Who we are */}
      <section className="mt-16">
        <h2 className="text-xl font-bold">The crew</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {OG_CRITICS.map((c) => (
            <li key={c.name} className="flex items-center gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground">
                {c.initials}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">
                  {c.name}
                  {c.badge && <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-primary"><Trophy className="size-3" /> {c.badge}</span>}
                </p>
                <p className="text-sm text-muted-foreground">{c.role}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Champions */}
      <section className="mt-16">
        <h2 className="text-xl font-bold">Bragging rights</h2>
        <ol className="mt-5 space-y-3">
          {HALL_OF_FAME.map((h) => (
            <li key={h.season} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-white/8 pb-3">
              <span className="w-12 font-mono text-sm text-muted-foreground">{h.season}</span>
              <span className="flex items-center gap-1.5 font-semibold">
                <Trophy className="size-4 text-[oklch(0.82_0.16_80)]" /> {h.champion}
              </span>
              <span className="text-sm text-muted-foreground">
                {h.score} · best pick {h.bestMovie.replace(/ \(.*\)/, "")} · biggest bust {h.bust.replace(/ \(.*\)/, "")}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Every season, pick by pick */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold">Every season, pick by pick</h2>
        <p className="mt-1 text-muted-foreground">Profit is 30-day domestic box office minus budget, in millions. Green made money, red didn&apos;t.</p>
        <div className="mt-6 space-y-4">
          {OG_SEASONS.map((season, si) => (
            <details key={season.year} open={si === 0} className="group rounded-2xl bg-card ring-1 ring-white/8">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5">
                <div>
                  <p className="font-semibold">{season.year} · {season.label}</p>
                  <p className="text-sm text-muted-foreground">{season.summary}</p>
                </div>
                <span className="flex shrink-0 items-center gap-1.5 text-sm text-primary">
                  <Trophy className="size-4" /> {season.champion}
                </span>
              </summary>
              <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
                {season.teams.map((t) => (
                  <div key={t.critic} className={cn("rounded-xl p-4 ring-1", t.critic === season.champion ? "bg-primary/10 ring-primary/40" : "ring-white/8")}>
                    <div className="flex items-baseline justify-between">
                      <p className="font-semibold">{t.critic}</p>
                      <p className={cn("font-[family-name:var(--font-display)] text-2xl font-semibold tabular-nums", t.final < 0 && "text-red-400")}>
                        {t.final > 0 ? "+" : ""}${Math.round(t.final)}M
                      </p>
                    </div>
                    <ul className="mt-3 space-y-1.5 text-sm">
                      {t.picks.map((pk) => (
                        <li key={pk.movie} className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0">
                            {pk.movie}
                            {pk.note && <span className="text-xs text-muted-foreground"> · {pk.note}</span>}
                          </span>
                          <span className={cn("shrink-0 tabular-nums", pk.profit === null ? "text-muted-foreground" : pk.profit >= 0 ? "text-emerald-400" : "text-red-400")}>
                            {pk.profit === null ? "—" : `${pk.profit >= 0 ? "+" : ""}${Math.round(pk.profit)}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {t.extras && <p className="mt-3 text-xs text-muted-foreground">{t.extras}</p>}
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* 2025 drama */}
      <section className="mt-16 grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold">2025&apos;s transaction log</h2>
          <p className="mt-1 text-sm text-muted-foreground">Every swap cost real (fake) money.</p>
          <ol className="mt-4 space-y-3 border-l border-white/10 pl-4">
            {OG_MOVES_2025.map((m, i) => (
              <li key={i} className="text-sm">
                <p className="text-xs text-muted-foreground">{m.date} · {m.who}</p>
                <p>{m.what}{m.cost > 0 && <span className="text-red-400"> (−${m.cost}M)</span>}</p>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h2 className="text-xl font-bold">Opening-weekend bets</h2>
          <p className="mt-1 text-sm text-muted-foreground">Closest guess on your first pick won $50M.</p>
          <ul className="mt-4 space-y-3">
            {OG_OPENING_BETS_2025.map((b) => {
              const off = Math.abs(b.guess - b.actual);
              const winner = off === Math.min(...OG_OPENING_BETS_2025.map((x) => Math.abs(x.guess - x.actual)));
              return (
                <li key={b.critic} className={cn("rounded-xl p-3 text-sm ring-1", winner ? "bg-primary/10 ring-primary/40" : "ring-white/8")}>
                  <p className="font-semibold">{b.critic} · {b.movie}</p>
                  <p className="text-muted-foreground">Guessed ${b.guess}M, opened at ${b.actual}M · off by ${off}M{winner && " · won $50M"}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* The old sheets, big */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold">Before the app</h2>
        <p className="mt-1 text-muted-foreground">How we ran it by hand. Tap any page to see it full size.</p>
        <div className="mt-6 space-y-10">
          {ARCHIVE.map((a) => (
            <figure key={a.src}>
              <a href={a.src} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl bg-white ring-1 ring-white/10 transition hover:ring-primary/60">
                <Image src={a.src} alt={a.alt} width={a.width} height={a.height} className="h-auto w-full" sizes="(min-width: 896px) 864px, 100vw" />
              </a>
              <figcaption className="mt-3 text-sm text-muted-foreground">{a.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Rules + ideas */}
      <section className="mt-16 grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold">Our original house rules</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            {HOUSE_RULES.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
        <div>
          <h2 className="text-xl font-bold">The napkin ideas that became the app</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            {OG_IDEAS.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      </section>

      {/* Close */}
      <section className="mt-16 rounded-2xl border border-white/10 p-8 text-center">
        <p className="text-lg font-semibold">“{MISSION}”</p>
        <p className="mt-2 text-sm text-muted-foreground">Bring your friends. We’ll keep the spreadsheet.</p>
        <Button size="lg" asChild
          className="mt-5 cinematic-glow bg-primary text-primary-foreground border-transparent font-semibold">
          <Link href="/login">Start your league</Link>
        </Button>
        <p className="mt-6 text-xs text-muted-foreground">Thanks to {THANKS.join(", ")}.</p>
      </section>
    </main>
  );
}
