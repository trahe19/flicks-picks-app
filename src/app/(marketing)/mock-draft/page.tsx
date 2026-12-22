import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProjections } from "@/services/projections.service";
import { isPremium } from "@/services/premium.service";
import { MockDraft, type MockMovie } from "@/components/draft/MockDraft";
import { MockYearSelect } from "@/components/draft/MockYearSelect";
import { releaseMonth } from "@/utils/lineup";
import { seasonMonths } from "@/utils/season";

export const metadata: Metadata = { title: "Mock draft" };

const OLDEST = 2000;

/**
 * Practice drafts against bots. Everyone gets last season and the upcoming one;
 * Premium can mock any season back to 2000.
 */
export default async function MockDraftPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const now = new Date();
  const upcoming = now.getUTCMonth() + 1 >= 12 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  const free = [upcoming, upcoming - 1];
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const premium = await isPremium(user?.id);

  const asked = Number((await searchParams).year);
  const wanted = Number.isInteger(asked) && asked >= OLDEST && asked <= upcoming ? asked : upcoming;
  const locked = !premium && !free.includes(wanted);
  const season = locked ? upcoming : wanted;

  const today = now.toISOString().slice(0, 10);
  const start = season === upcoming && today > `${season}-04-01` ? today : `${season}-04-01`;
  const list = await getProjections(start, `${season}-12-31`);
  const pool: MockMovie[] = list
    .map((p) => ({ id: p.movie_id, title: p.title, poster_url: p.poster_url, release_date: p.release_date, points: p.points, month: releaseMonth(p.release_date, season) ?? 0 }))
    .filter((m) => m.month > 0);
  const months = seasonMonths().map((m) => m.month).filter((m) => pool.some((p) => p.month === m));
  const years = Array.from({ length: upcoming - OLDEST + 1 }, (_, i) => upcoming - i).map((y) => ({ year: y, locked: !premium && !free.includes(y) }));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Mock draft · {season}</h1>
          <p className="text-sm text-muted-foreground">
            Practice against bots using our projections, then see your grade.{" "}
            {premium ? "Premium: any season since 2000." : (
              <>
                Free for {upcoming - 1} and {upcoming}.{" "}
                <Link href="/premium" className="text-primary hover:underline">Premium</Link> unlocks every season since 2000.
              </>
            )}
          </p>
        </div>
        <MockYearSelect years={years} year={season} />
      </header>
      {locked && (
        <p className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
          <Lock className="size-4 text-primary" /> Mocking {wanted} is part of <Link href="/premium" className="font-medium text-primary hover:underline">Premium</Link>. Here&apos;s {upcoming} instead.
        </p>
      )}
      {pool.length < 30 ? (
        <p className="text-sm text-muted-foreground">Not enough {season} releases on file yet. Check back soon.</p>
      ) : (
        <MockDraft key={season} pool={pool} months={months} storageKey={`mock-draft-${season}`} />
      )}
    </div>
  );
}
