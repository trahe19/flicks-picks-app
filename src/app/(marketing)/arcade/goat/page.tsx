import type { Metadata } from "next";
import Link from "next/link";
import { GoatDraft } from "@/components/arcade/GoatDraft";
import { ChallengeButton } from "@/components/duel/ChallengeButton";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { getAllTimePosters } from "@/services/all-time.service";
import { GOAT_RULES } from "@/utils/goat";

export const metadata: Metadata = { title: "GOAT Draft · Arcade" };
export const revalidate = 3600;

export default async function ArcadePage() {
  const posters = await getAllTimePosters();
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <ArcadeTabs active="goat" />
      <header className="space-y-2 text-center">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
          GOAT <span className="text-primary">DRAFT</span>
        </h1>
        <p className="mx-auto max-w-xl text-muted-foreground">
          Build the greatest movie team of all time. Every pick spins a random decade, studio, director or star, and you
          get {25} seconds to choose. Fill every genre. Highest score wins.
        </p>
      </header>
      <ScoringGuide game="goat" />
      <GoatDraft posters={posters} />
      <div className="flex justify-center">
        <ChallengeButton game="goat" />
      </div>
      <details className="mx-auto max-w-xl rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-semibold">How movies are scored</summary>
        <ul className="mt-3 space-y-1 text-muted-foreground">
          {GOAT_RULES.map((r) => (
            <li key={r.label}>
              <span className="font-medium text-foreground">{r.label}:</span> {r.detail}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Numbers are approximate. See every movie&apos;s score on the{" "}
          <Link href="/greats" className="text-primary underline">All-Time Greats</Link> list.
        </p>
      </details>
    </main>
  );
}
