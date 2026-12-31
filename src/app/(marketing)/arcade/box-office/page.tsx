import type { Metadata } from "next";
import Link from "next/link";
import { Trophy, Target } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { BoxOfficeCall } from "@/components/arcade/BoxOfficeCall";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { getLeaderboard, getPredictor, getUpcomingOpenings } from "@/services/predictions.service";
import { ShareToLobby } from "@/components/arcade/ShareToLobby";
import { easternDay } from "@/utils/streak";
import { formatMoney } from "@/utils/predictions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Box Office Call · Arcade" };
export const dynamic = "force-dynamic";

export default async function BoxOfficeCallPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [upcoming, board, me] = await Promise.all([
    getUpcomingOpenings(user?.id ?? null),
    getLeaderboard(user?.id ?? null),
    user ? getPredictor(user.id) : Promise.resolve(null),
  ]);
  const scored = me?.past.filter((p) => p.accuracy !== null) ?? [];
  const waiting = me?.past.filter((p) => p.accuracy === null) ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <ArcadeTabs active="boxoffice" />
      <header className="space-y-1 text-center">
        <h1 className="arcade-title text-3xl sm:text-4xl">Box Office Call</h1>
        <p className="text-sm text-muted-foreground">
          Call the US opening weekend (Friday to Sunday) for upcoming releases. The closer you are, the higher your accuracy. Calls lock when the
          movie opens.
        </p>
      </header>
      <ScoringGuide game="boxoffice" />

      {me && (
        <section className="grid gap-3 rounded-2xl border p-4 sm:grid-cols-4">
          <Stat label="Your rating" value={me.stats.scored ? me.stats.rating.toFixed(1) : "—"} sub={me.rank ? `#${me.rank} of ${me.players}` : "Needs a scored call"} />
          <Stat label="Average accuracy" value={me.stats.average !== null ? `${me.stats.average.toFixed(1)}%` : "—"} />
          <Stat label="Calls" value={String(me.stats.calls)} sub={`${me.stats.scored} scored`} />
          <Stat label="Best call" value={me.stats.best !== null ? `${me.stats.best.toFixed(1)}%` : "—"} />
          {me.stats.scored > 0 && (
            <div className="flex justify-center sm:col-span-4">
              <ShareToLobby game="box_office" roundKey={easternDay()} />
            </div>
          )}
          {me.badges.length > 0 && (
            <div className="flex flex-wrap gap-2 sm:col-span-4">
              {me.badges.map((b) => (
                <span key={b.key} title={b.description} className="rounded-full border border-primary/50 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {b.label}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-bold">
          <Target className="size-4 text-primary" /> Next four weeks
        </h2>
        <BoxOfficeCall movies={upcoming} signedIn={!!user} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-bold">
            <Trophy className="size-4 text-primary" /> Leaderboard
          </h2>
          <p className="text-xs text-muted-foreground">
            Rating rewards a long record: it&apos;s your average accuracy with a few 50% calls mixed in, so one lucky guess doesn&apos;t top the board.
          </p>
          {board.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No scored calls yet. The first openings are scored the Monday after they open.</p>
          ) : (
            <ol className="divide-y rounded-2xl border">
              {board.rows.map((r) => (
                <li key={r.user_id} className={cn("flex items-center gap-3 px-3 py-2 text-sm", r.isMe && "bg-primary/10")}>
                  <span className="w-6 text-right font-bold tabular-nums text-muted-foreground">{r.rank}</span>
                  <Link href={`/u/${r.user_id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                    {r.isMe ? "You" : r.name}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {r.scored} call{r.scored === 1 ? "" : "s"} · {r.average.toFixed(0)}%
                  </span>
                  <span className="w-12 text-right font-bold tabular-nums">{r.rating.toFixed(1)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {me && (
          <section className="space-y-3">
            <h2 className="font-bold">Your calls</h2>
            {me.past.length === 0 && <p className="text-sm text-muted-foreground">No calls yet.</p>}
            <ul className="space-y-1.5">
              {[...waiting, ...scored].slice(0, 20).map((p) => (
                <li key={p.movie_id} className="flex items-center gap-2 rounded-lg bg-muted/30 p-1.5 text-sm">
                  <MiniPoster src={p.poster_url} title={p.title} className="h-9 w-6 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      You: {formatMoney(p.predicted)}
                      {p.actual !== null ? ` · Actual: ${formatMoney(p.actual)}` : ` · ${formatRelease(p.release_date)}`}
                    </span>
                  </span>
                  <span className={cn("text-sm font-bold tabular-nums", p.accuracy === null ? "text-muted-foreground" : "text-primary")}>
                    {p.accuracy === null ? "Pending" : `${p.accuracy.toFixed(1)}%`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-black tabular-nums">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
