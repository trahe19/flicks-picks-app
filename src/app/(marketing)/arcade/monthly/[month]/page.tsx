import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { RotateCcw, ChevronLeft, ChevronRight, Trophy, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getChallenge, getEntryPicks, type BoardRow, type PoolItem } from "@/services/challenge.service";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { ChallengeBuilder } from "@/components/arcade/ChallengeBuilder";
import { WrappedShare } from "@/components/ratings/WrappedShare";
import { SALARY_CAP, SLOTS, addMonths, finalDate, lockTime, monthLabel, openMonth, type PickInput } from "@/utils/challenge";
import { cn } from "@/lib/utils";

export const maxDuration = 120;

type Props = { params: Promise<{ month: string }>; searchParams: Promise<{ board?: string; view?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { month } = await params;
  return { title: `Monthly Challenge · ${/^\d{4}-\d{2}$/.test(month) ? monthLabel(month) : ""}` };
}

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://flicks-picks-app.vercel.app";
const money = (n: number) => `$${n.toLocaleString()}`;
const etDate = (d: Date) =>
  d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" });

function Lineup({ picks, pool, showPoints }: { picks: PickInput[]; pool: PoolItem[]; showPoints: boolean }) {
  const byKey = new Map(pool.map((p) => [p.key, p]));
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {SLOTS.map((s) => {
        const key = picks.find((p) => p.slot === s.key)?.key;
        const item = key ? byKey.get(key) : undefined;
        return (
          <li key={s.key} className="flex flex-col items-center gap-1 rounded-xl border p-2 text-center">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</span>
            {item?.image ? (
              <Image src={item.image} alt="" width={48} height={72} unoptimized className={item.kind === "movie" ? "h-18 w-12 rounded object-cover" : "size-14 rounded-full object-cover"} />
            ) : (
              <span className="h-18 w-12 rounded bg-muted" />
            )}
            <p className="line-clamp-2 text-xs font-medium leading-tight">{item?.name ?? "—"}</p>
            {item && (
              <p className="text-xs tabular-nums text-muted-foreground">
                {showPoints ? <span className="font-semibold text-primary">{item.points.toFixed(1)} pts</span> : money(item.salary)}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Board({ rows, month, empty }: { rows: BoardRow[]; month: string; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ol className="divide-y rounded-2xl border">
      {rows.map((r) => (
        <li key={r.user_id} className={cn("flex items-center gap-3 px-3 py-2", r.isMe && "bg-primary/10")}>
          <span className="w-8 text-right text-sm font-bold tabular-nums text-muted-foreground">
            {r.rank === 1 ? <Trophy className="ml-auto size-4 text-primary" /> : r.rank}
          </span>
          <Link href={`/arcade/monthly/${month}?view=${r.user_id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
            {r.isMe ? "You" : r.name}
          </Link>
          <Link href={`/u/${r.user_id}`} aria-label={`${r.name}'s profile`} title="Profile" className="rounded-full p-1 text-muted-foreground hover:text-primary">
            <UserRound className="size-4" />
          </Link>
          <span className="text-sm font-bold tabular-nums">{r.points.toFixed(1)}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function MonthlyChallengePage({ params, searchParams }: Props) {
  const { month } = await params;
  const { board = "everyone", view } = await searchParams;
  if (!/^\d{4}-\d{2}$/.test(month)) notFound();
  const latest = addMonths(openMonth(), 1);
  if (month > latest || month < "2026-01") notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const c = await getChallenge(month, user?.id ?? null);
  const lock = lockTime(month);
  const lockLabel = etDate(lock);
  const viewing = view && c.status !== "open" ? await getEntryPicks(month, view) : null;
  const viewingName = view ? c.board.concat(c.friends).find((r) => r.user_id === view)?.name : null;
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <ArcadeTabs active="monthly" />
      <header className="space-y-3 text-center">
        <div className="flex items-center justify-center gap-3">
          {prev >= "2026-12" && (
            <Link href={`/arcade/monthly/${prev}`} aria-label="Previous month" className="rounded-full border p-1.5 hover:border-primary/60">
              <ChevronLeft className="size-4" />
            </Link>
          )}
          <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
            {monthLabel(month).split(" ")[0].toUpperCase()} <span className="text-primary">CHALLENGE</span>
          </h1>
          {next <= latest && (
            <Link href={`/arcade/monthly/${next}`} aria-label="Next month" className="rounded-full border p-1.5 hover:border-primary/60">
              <ChevronRight className="size-4" />
            </Link>
          )}
        </div>
        <p className="mx-auto max-w-2xl text-muted-foreground">
          {money(SALARY_CAP)} to spend on {monthLabel(month)}&apos;s new releases: 3 movies, 2 actors and a director.
          The biggest names cost the most, so find the bargains. Scored with the same FlicksPoints as your guild. Play against friends
          or everyone on FlicksPicks, every month of the year.
        </p>
        <p className="text-sm">
          {c.status === "open" && (
            <>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 font-semibold text-primary">Open</span> Lineups lock {lockLabel}
            </>
          )}
          {c.status === "live" && (
            <>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-400">Live</span> Scores update daily · final{" "}
              {new Date(`${finalDate(month)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
            </>
          )}
          {c.status === "final" && <span className="rounded-full bg-muted px-2 py-0.5 font-semibold">Final</span>}
          <span className="text-muted-foreground"> · {c.entrants} {c.entrants === 1 ? "player" : "players"}</span>
        </p>
      </header>
      <ScoringGuide game="monthly" />

      {/* Practice room: unlimited replays of finished months (Premium) */}
      <Link
        href="/arcade/monthly/practice"
        className="group relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-pink-400/40 p-5 transition hover:-translate-y-0.5 hover:border-pink-400 sm:flex-row sm:items-center sm:p-6"
        style={{ background: "radial-gradient(120% 140% at 0% 0%, rgba(255,79,163,0.22), transparent 55%), linear-gradient(135deg, #1a0d16, #0d0a0c 60%, #241a0b)" }}
      >
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-pink-500/15 ring-1 ring-pink-400/50 shadow-[0_0_24px_rgba(255,79,163,0.35)]">
          <RotateCcw className="size-7 text-pink-300 transition group-hover:-rotate-45" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="font-[family-name:var(--font-display)] text-2xl font-semibold text-white">Practice any past month</span>
            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">Premium</span>
          </span>
          <span className="mt-1 block text-sm text-white/70">
            Already set this month&apos;s lineup? Replay a finished month with its real results. Unlimited rounds, each graded against the best lineup anyone could have built.
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-pink-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-pink-500/30 transition group-hover:bg-pink-400">
          Start practicing →
        </span>
      </Link>

      {c.pool.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground">This month&apos;s movies aren&apos;t loaded yet. Check back soon.</p>
      ) : c.status === "open" ? (
        user ? (
          <ChallengeBuilder month={month} pool={c.pool} initial={c.entry?.picks ?? null} lockLabel={lockLabel} />
        ) : (
          <div className="space-y-4 text-center">
            <Link href={`/login?next=/arcade/monthly/${month}`} className="inline-block rounded-full bg-primary px-5 py-2 font-semibold text-primary-foreground">
              Sign in to build your lineup
            </Link>
            <p className="text-sm text-muted-foreground">{c.pool.length} movies, actors and directors to pick from.</p>
          </div>
        )
      ) : (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">{viewing ? `${viewingName ?? "Player"}'s lineup` : "Your lineup"}</h2>
            {(viewing ? undefined : c.entry) && (
              <p className="text-sm">
                <span className="text-2xl font-black tabular-nums text-primary">{c.entry!.points.toFixed(1)}</span> pts
                {c.entry!.rank && <span className="text-muted-foreground"> · #{c.entry!.rank} of {c.entrants}</span>}
              </p>
            )}
          </div>
          {viewing ? (
            <>
              <Lineup picks={viewing} pool={c.pool} showPoints />
              <Link href={`/arcade/monthly/${month}`} className="text-sm text-primary hover:underline">Back to yours</Link>
            </>
          ) : c.entry ? (
            <Lineup picks={c.entry.picks} pool={c.pool} showPoints />
          ) : (
            <p className="text-sm text-muted-foreground">
              You didn&apos;t enter this month.{" "}
              <Link href={`/arcade/monthly/${openMonth()}`} className="text-primary hover:underline">Build next month&apos;s lineup</Link>
            </p>
          )}
        </section>
      )}

      {c.status === "open" && c.entry && user && (
        <section className="space-y-2 rounded-2xl border p-4 text-center">
          <p className="text-sm font-medium">Challenge your friends</p>
          <WrappedShare imageUrl="" pageUrl={`${SITE}/arcade/monthly/${month}`} title={`Beat my ${monthLabel(month)} FlicksPicks lineup`} linkOnly />
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold">Leaderboard</h2>
          <div className="ml-auto flex gap-1 rounded-full border p-1 text-sm">
            {(["everyone", "friends"] as const).map((b) => (
              <Link
                key={b}
                href={`/arcade/monthly/${month}?board=${b}`}
                className={cn("rounded-full px-3 py-1 capitalize", board === b ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
              >
                {b}
              </Link>
            ))}
          </div>
        </div>
        {c.status === "open" ? (
          <p className="text-sm text-muted-foreground">
            {c.entrants} {c.entrants === 1 ? "lineup" : "lineups"} in so far. Lineups stay secret until {lockLabel}, then scores roll in as the movies open.
          </p>
        ) : board === "friends" ? (
          <Board rows={c.friends} month={month} empty={user ? "None of the people you follow played this month." : "Sign in to see friends."} />
        ) : (
          <Board rows={c.board} month={month} empty="No one played this month." />
        )}
      </section>

      <details className="mx-auto max-w-xl rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-semibold">How it works</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Every English-language movie opening in US theaters that month is in the pool, plus their top two billed actors and directors.</li>
          <li>Salaries follow supply and demand: in a stacked month the big names cost less, in a thin month the few stars cost a fortune. The best pick in every spot costs about one and a half times the cap, so every lineup needs a couple of bargains. Salaries never change once the pool opens.</li>
          <li>Picks score like guilds: box office, profit, reviews and bonuses from each movie&apos;s first four weeks.</li>
          <li>Actors and directors earn a share of their movie&apos;s points (leads and directors the most). Two movies that month? Both count.</li>
          <li>Lineups lock as the month starts. Results are final once every movie&apos;s first four weeks are in.</li>
        </ul>
      </details>
    </main>
  );
}
