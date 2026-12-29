import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getInsights } from "@/services/insights.service";

export const metadata: Metadata = { title: "Admin — Insights" };
export const dynamic = "force-dynamic";

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) : "—";

/** What real players do: the numbers behind "is there a market", "what's confusing", "what's too much". Admin layout gates access. */
export default async function AdminInsightsPage() {
  const i = await getInsights();
  const top = Math.max(1, i.funnel[0]?.count ?? 1);
  const maxWeek = Math.max(1, ...i.signupsByWeek.map((w) => w.count));
  const realUsers = Math.max(1, i.users.total);

  return (
    <div className="space-y-10">
      <PageHeader title="Insights" description={`Real players only (no bots, no sim leagues). Updated ${fmt(i.generatedAt)} ET.`} />

      {/* North star first */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active leagues" value={i.leagues.activeThisMonth} sub={`of ${i.leagues.total} real leagues · half the members did something in 30 days`} star />
        <Stat label="Players" value={i.users.total} sub={`+${i.users.new7d} this week · +${i.users.new30d} in 30 days`} />
        <Stat label="Active players (30d)" value={i.users.active30d} sub={`${Math.round((i.users.active30d / realUsers) * 100)}% of everyone`} />
        <Stat label="Leagues drafted" value={i.leagues.drafted} sub={`${i.leagues.avgMembers} players per league on average`} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Signup to active</h2>
        <p className="text-sm text-muted-foreground">Where people drop off. The biggest drop is the most confusing step.</p>
        <div className="space-y-2">
          {i.funnel.map((s, idx) => {
            const prev = idx ? i.funnel[idx - 1].count : s.count;
            const kept = prev ? Math.round((s.count / prev) * 100) : 0;
            return (
              <div key={s.label} className="grid grid-cols-[9rem_1fr_6rem] items-center gap-3 text-sm">
                <div>
                  <p className="font-medium">{s.label}</p>
                  <p className="text-xs text-muted-foreground">{s.hint}</p>
                </div>
                <div className="h-7 overflow-hidden rounded-md bg-muted/40">
                  <div className="flex h-full items-center rounded-md bg-primary/80 px-2 text-xs font-semibold text-primary-foreground" style={{ width: `${Math.max(6, (s.count / top) * 100)}%` }}>
                    {s.count}
                  </div>
                </div>
                <p className="text-right text-xs tabular-nums text-muted-foreground">{idx ? `${kept}% kept` : ""}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Signups by week</h2>
        <div className="flex h-32 items-end gap-2">
          {i.signupsByWeek.map((w) => (
            <div key={w.week} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs tabular-nums text-muted-foreground">{w.count || ""}</span>
              <div className="w-full rounded-t-md bg-primary/70" style={{ height: `${Math.max(3, (w.count / maxWeek) * 88)}px` }} />
              <span className="text-[10px] text-muted-foreground">{w.week}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Feature usage (last 30 days)</h2>
        <p className="text-sm text-muted-foreground">Anything under 5% of players is a candidate to simplify or cut.</p>
        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Feature</th>
                <th className="px-4 py-2 text-right font-medium">Players</th>
                <th className="px-4 py-2 text-right font-medium">% of players</th>
                <th className="px-4 py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {i.features.map((f) => {
                const pct = Math.round((f.users30d / realUsers) * 100);
                return (
                  <tr key={f.feature} className="border-b last:border-0">
                    <td className="px-4 py-2">{f.feature}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{f.users30d}</td>
                    <td className={`px-4 py-2 text-right tabular-nums ${pct < 5 ? "text-destructive" : ""}`}>{pct}%</td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">{f.actions30d}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">What players are telling us</h2>
        {i.feedback.length === 0 ? (
          <p className="rounded-xl border p-4 text-sm text-muted-foreground">
            No Help chat messages yet. If people are using the site, that usually means the chat is hard to find, not that nothing&apos;s confusing.
          </p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {i.feedback.map((f, k) => (
              <li key={k} className="space-y-1 p-3 text-sm">
                <p className="text-xs text-muted-foreground">
                  {f.kind ?? "message"} · {f.page ?? "unknown page"} · {fmt(f.createdAt)}
                </p>
                <p>{f.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Site and data health</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Last stats refresh" value={fmt(i.data.lastStatsRefresh)} sub="Nightly job (box office, reviews)" small />
          <Stat
            label="Released movies missing box office"
            value={`${i.data.releasedMissingBoxOffice} / ${i.data.releasedThisSeason}`}
            sub="These can't earn box office or profit points until it's reported"
            small
          />
        </div>
      </section>

      <section className="space-y-2 rounded-xl border border-dashed p-4 text-sm">
        <h2 className="font-semibold">Not tracked yet (needs a free tool)</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Visits, traffic sources, page speed: Vercel Analytics</li>
          <li>Clicks, drop-off by page, session replays: PostHog</li>
          <li>Errors as they happen: Sentry</li>
          <li>Live site up/down alerts: UptimeRobot or Better Stack</li>
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, star, small }: { label: string; value: number | string; sub: string; star?: boolean; small?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${star ? "border-primary/60 bg-primary/5" : ""}`}>
      <p className="text-xs font-medium text-muted-foreground">
        {label}
        {star && <span className="ml-1.5 text-primary">North star</span>}
      </p>
      <p className={`${small ? "text-xl" : "text-3xl"} mt-1 font-semibold tabular-nums`}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}
