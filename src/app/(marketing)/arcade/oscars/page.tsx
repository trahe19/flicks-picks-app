import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { OscarBallot } from "@/components/arcade/OscarBallot";
import { ballotLeaderboard, ballotLock, ballotSeason, getBallot } from "@/services/ballots.service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Oscar Ballot · Arcade" };
export const dynamic = "force-dynamic";

export default async function OscarBallotPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const season = await ballotSeason();
  const [categories, board] = season ? await Promise.all([getBallot(season, user?.id ?? null), ballotLeaderboard(season, user?.id ?? null)]) : [[], []];
  const lock = season ? ballotLock(season) : null;
  const locked = !!lock && new Date() >= lock;
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <ArcadeTabs active="oscars" />
      <header className="space-y-1 text-center">
        <h1 className="text-3xl font-black tracking-tight">Oscar Ballot</h1>
        <p className="text-sm text-muted-foreground">
          Pick the winner in every category. Best Picture is worth 3, the other big categories 2, the rest 1.
          {lock && ` Ballots lock ${lock.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" })}.`}
        </p>
      </header>
      <ScoringGuide game="oscars" />
      {!season || categories.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">The ballot opens when Oscar nominations are announced.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <OscarBallot season={season} categories={categories} locked={locked} signedIn={!!user} />
          <aside className="space-y-2">
            <h2 className="font-bold">Leaderboard</h2>
            {board.length === 0 ? (
              <p className="text-sm text-muted-foreground">Scores come in as winners are announced.</p>
            ) : (
              <ol className="divide-y rounded-xl border text-sm">
                {board.map((r) => (
                  <li key={r.user_id} className={cn("flex items-center gap-2 px-3 py-1.5", r.isMe && "bg-primary/10")}>
                    <span className="w-5 text-right font-bold text-muted-foreground">{r.rank}</span>
                    <Link href={`/u/${r.user_id}`} className="flex-1 truncate hover:underline">
                      {r.isMe ? "You" : r.name}
                    </Link>
                    <span className="font-bold tabular-nums">{r.points}</span>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
