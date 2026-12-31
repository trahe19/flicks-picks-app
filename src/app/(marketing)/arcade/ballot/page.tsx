import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { OscarBallot } from "@/components/arcade/OscarBallot";
import { LiveRefresh } from "@/components/arcade/LiveRefresh";
import { ballotLeaderboard, ballotLock, ballotSeason, getBallot } from "@/services/ballots.service";
import { freshenOscars, nominationsOut, oscarNightLive } from "@/services/oscars-sync.service";
import { awardsDates } from "@/services/playoff.service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Awards Ballot · Arcade" };
export const dynamic = "force-dynamic";

const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/**
 * Awards Ballot: once nominations are announced, pick a winner in every category; ballots lock the
 * afternoon of the show, and on awards night the scores update live as each winner is read out.
 */
export default async function OscarBallotPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const season = ballotSeason();
  const dates = awardsDates(season);
  let categories = await getBallot(season, user?.id ?? null);
  // Nominees the morning they're announced; winners as they're read out (see freshenOscars).
  const before = categories.reduce((n, c) => n + c.nominees.filter((x) => x.won).length, 0);
  await freshenOscars(season, categories.length > 0);
  if (nominationsOut(season)) {
    const after = await getBallot(season, user?.id ?? null);
    if (after.length !== categories.length || after.reduce((n, c) => n + c.nominees.filter((x) => x.won).length, 0) !== before) categories = after;
  }
  const board = categories.length ? await ballotLeaderboard(season, user?.id ?? null) : [];
  const lock = ballotLock(season);
  const locked = new Date() >= lock;
  const live = oscarNightLive(season);
  const announced = categories.filter((c) => c.decided).length;
  const final = categories.length > 0 && announced === categories.length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <ArcadeTabs active="oscars" />
      {live && !final && <LiveRefresh seconds={30} />}
      <header className="space-y-1 text-center">
        <h1 className="arcade-title flex items-center justify-center gap-3 text-3xl sm:text-4xl">
          Awards Ballot
          {live && !final && <span className="rounded-full bg-red-500/90 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">Live</span>}
        </h1>
        <p className="text-sm text-muted-foreground">
          {categories.length === 0
            ? `Nominations are announced ${longDate(dates.nominations)}. The ballot opens that morning, and the big show is ${longDate(dates.oscars)}.`
            : final
              ? `Every winner is in. Final standings for this awards season.`
              : live || locked
                ? `${announced} of ${categories.length} winners announced. Scores update as each one is read out.`
                : `Pick the winner in every category. Best Picture is worth 3, the other big categories 2, the rest 1. Ballots lock ${lock.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" })}, before the show.`}
        </p>
      </header>
      <ScoringGuide game="oscars" />
      {categories.length === 0 ? (
        <p className="border-l-2 border-primary pl-4 text-sm text-muted-foreground">
          Come back {longDate(dates.nominations)}: the nominees appear here as soon as they&apos;re announced.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <OscarBallot season={season} categories={categories} locked={locked} signedIn={!!user} />
          <aside className="space-y-2 lg:sticky lg:top-20 lg:self-start">
            <h2 className="font-bold">{final ? "Final standings" : live ? "Live standings" : "Leaderboard"}</h2>
            {board.length === 0 ? (
              <p className="text-sm text-muted-foreground">{locked ? "Scores come in as winners are announced." : "Standings start on awards night."}</p>
            ) : (
              <ol className="divide-y divide-white/8 text-sm">
                {board.map((r) => (
                  <li key={r.user_id} className={cn("flex items-center gap-2 py-1.5", r.isMe && "text-primary")}>
                    <span className="w-5 text-right font-bold text-muted-foreground">{r.rank}</span>
                    <Link href={`/u/${r.user_id}`} className="flex-1 truncate hover:underline">
                      {r.isMe ? "You" : r.name}
                    </Link>
                    <span className="text-xs text-muted-foreground">{r.correct} right</span>
                    <span className="w-6 text-right font-bold tabular-nums">{r.points}</span>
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
