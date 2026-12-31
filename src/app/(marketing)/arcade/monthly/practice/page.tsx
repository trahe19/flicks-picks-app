import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Crown, Shuffle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isPremium } from "@/services/premium.service";
import { getChallenge } from "@/services/challenge.service";
import { randomPracticeMonth, readyMonth } from "@/services/arcade-stats.service";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { ChallengeBuilder } from "@/components/arcade/ChallengeBuilder";
import { challengeStatus, monthLabel } from "@/utils/challenge";

export const metadata: Metadata = { title: "Monthly Challenge practice" };
export const maxDuration = 60;

/** Premium: play the Monthly Challenge for a random past month, as many times as you like. */
export default async function PracticePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const premium = await isPremium(user?.id);

  if (!premium) {
    return (
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <ArcadeTabs active="monthly" />
        <div className="space-y-3 rounded-2xl bg-card p-8 text-center ring-1 ring-amber-400/30">
          <Crown className="mx-auto size-8 text-amber-400" />
          <h1 className="arcade-title text-3xl sm:text-4xl">Practice any past month</h1>
          <p className="text-muted-foreground">Premium members can replay the Monthly Challenge for random past months, unlimited, and see how close they get to the best possible lineup.</p>
          <Link href="/premium" className="inline-block rounded-full bg-amber-400 px-5 py-2 text-sm font-bold text-black">See Premium</Link>
        </div>
      </main>
    );
  }

  if (!m || !/^\d{4}-\d{2}$/.test(m) || challengeStatus(m) !== "final" || !(await readyMonth(m))) {
    const month = await randomPracticeMonth(m);
    if (month) redirect(`/arcade/monthly/practice?m=${month}`);
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-muted-foreground">Couldn&apos;t deal a month right now. Try again in a minute.</p>
      </main>
    );
  }

  const c = await getChallenge(m, null);
  // Hide the answers: points only come back after you lock in.
  const pool = c.pool.map((p) => ({ ...p, points: 0 }));

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <ArcadeTabs active="monthly" />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">Premium practice</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">{monthLabel(m)}</h1>
          <p className="text-sm text-muted-foreground">Build your best $100,000 lineup for this month. We&apos;ll score it with what really happened.</p>
        </div>
        <Link href="/arcade/monthly/practice" className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium hover:border-primary/60">
          <Shuffle className="size-4" /> Different month
        </Link>
      </header>
      <ScoringGuide game="monthly" />
      <ChallengeBuilder key={m} month={m} pool={pool} initial={null} lockLabel="" practice />
    </main>
  );
}
