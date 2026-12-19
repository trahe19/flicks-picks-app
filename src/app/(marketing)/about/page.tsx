import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ARCHIVE, CELEBRATION, HALL_OF_FAME, HOUSE_RULES, LETTER, MISSION, OG_CRITICS, THANKS } from "@/content/about";

export const metadata: Metadata = {
  title: "About",
  description: "Who we are and how FlicksPicks started: four roommates, a Google Sheet and a lot of box office trash talk.",
};

/** Short and personal: a note from us, who we are, our champions, and the old sheets. */
export default function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 pb-20 pt-12 sm:pt-16">
      {/* A note from us */}
      <section className="grid items-center gap-8 sm:grid-cols-[1fr_220px]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">About us</p>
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
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-sm font-black text-[oklch(0.06_0_0)]">
                {c.initials}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">
                  {c.name}
                  {c.badge && <span className="ml-2 text-xs font-normal text-[oklch(0.82_0.16_80)]">🏆 {c.badge}</span>}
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

      {/* The old sheets */}
      <section className="mt-16">
        <h2 className="text-xl font-bold">Before the app</h2>
        <p className="mt-1 text-sm text-muted-foreground">Scroll through how we ran it by hand.</p>
        <div className="-mx-4 mt-5 flex snap-x gap-4 overflow-x-auto px-4 pb-2">
          {ARCHIVE.map((a) => (
            <figure key={a.src} className="w-72 shrink-0 snap-start overflow-hidden rounded-xl border border-white/10">
              <Image src={a.src} alt={a.alt} width={a.width} height={a.height}
                className="h-44 w-full bg-white object-cover object-top" sizes="288px" />
              <figcaption className="px-3 py-2 text-xs text-muted-foreground">{a.caption}</figcaption>
            </figure>
          ))}
        </div>
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Our original house rules</summary>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
            {HOUSE_RULES.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </details>
      </section>

      {/* Close */}
      <section className="mt-16 rounded-2xl border border-white/10 p-8 text-center">
        <p className="text-lg font-semibold">“{MISSION}”</p>
        <p className="mt-2 text-sm text-muted-foreground">Bring your friends. We’ll keep the spreadsheet.</p>
        <Button size="lg" asChild
          className="mt-5 cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold">
          <Link href="/login">Start your league</Link>
        </Button>
        <p className="mt-6 text-xs text-muted-foreground">Thanks to {THANKS.join(", ")}.</p>
      </section>
    </main>
  );
}
