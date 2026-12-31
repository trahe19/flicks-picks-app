import type { Metadata } from "next";
import Link from "next/link";
import { GoatDraft } from "@/components/arcade/GoatDraft";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { getAllTimePosters } from "@/services/all-time.service";
import { GOAT_RULES } from "@/utils/goat";

export const metadata: Metadata = { title: "GOAT Draft · Arcade" };
export const revalidate = 3600;

export default async function GoatPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  const posters = await getAllTimePosters();
  return (
    <DailyPage
      tab="goat"
      duel="goat"
      wide
      href="/arcade/goat"
      title="GOAT Draft"
      how="Build the greatest movie team of all time. Every pick spins a decade, studio, director or star; 25 seconds to choose. Same spins for everyone today."
      practiceHow="Unlimited drafts: pass the phone for Versus, or take on the bot. Practice doesn't count toward your stats or streak."
      practice={practice}
      after={
        <>
          <ScoringGuide game="goat" />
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
        </>
      }
    >
      <GoatDraft key={practice ? "practice" : "daily"} posters={posters} practice={practice} />
    </DailyPage>
  );
}
