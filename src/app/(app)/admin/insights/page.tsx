import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getInsights, type Pulse } from "@/services/insights.service";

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

      <PulseCard pulse={i.pulse} />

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
                <p className="text-right text-xs tabular-nums text-muted-foreground">{idx ? `${Math.min(100, kept)}% kept` : ""}</p>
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
        <h2 className="text-lg font-semibold">Audience</h2>
        <p className="text-sm text-muted-foreground">What our players like, counted by player (never who). This is the data studios and advertisers would pay for at scale.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <TopList title="Genres they love" rows={i.audience.genres.map((g) => [g.name, g.players])} />
          <TopList title="Most-followed actors & directors" rows={i.audience.talent.map((t) => [`${t.name}${t.role === "director" ? " (dir.)" : ""}`, t.followers])} />
          <TopList title="Most on watchlists" rows={i.audience.watchlist.map((w) => [w.title, w.players])} />
          <TopList title="Most common Top Four picks" rows={i.audience.favorites.map((f) => [f.title, f.players])} />
        </div>
        <h3 className="pt-2 text-sm font-semibold">
          From the welcome questions <span className="font-normal text-muted-foreground">· {i.audience.answered} answered (all optional)</span>
        </h3>
        <div className="grid gap-3 md:grid-cols-3">
          <TopList title="Age" rows={i.audience.age} />
          <TopList title="Gender" rows={i.audience.gender} />
          <TopList title="Goes to the movies" rows={i.audience.theater} />
          <TopList title="Streams on" rows={i.audience.streaming} />
          <TopList title="Heard about us from" rows={i.audience.heard} />
          <TopList title="Says they love" rows={i.audience.statedGenres} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Where people spend time (30 days)</h2>
        {!i.usage.tracked ? (
          <p className="rounded-xl border p-4 text-sm text-muted-foreground">Page tracking starts once the events table is set up (migration 20261229120000).</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <TopList title="Most-visited pages (views)" rows={i.usage.pages.map((p) => [p.path, p.views])} />
            <TopList title="Most-visited pages (players)" rows={[...i.usage.pages].sort((a, b) => b.players - a.players).map((p) => [p.path, p.players])} />
          </div>
        )}
        <div className="rounded-xl border p-4 text-sm">
          <p className="font-medium">A/B test: Lobby &quot;Everyone&quot; feed</p>
          <p className="mb-2 text-xs text-muted-foreground">Half of players get quality-ranked (&quot;top&quot;), half newest first. The one with more views per player and fewer &quot;less like this&quot; taps wins.</p>
          {i.usage.experiment.length === 0 ? (
            <p className="text-xs text-muted-foreground">No data yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 font-medium">Group</th>
                  <th className="py-1 text-right font-medium">Players</th>
                  <th className="py-1 text-right font-medium">Lobby views</th>
                  <th className="py-1 text-right font-medium">Views / player</th>
                  <th className="py-1 text-right font-medium">Less like this</th>
                </tr>
              </thead>
              <tbody>
                {i.usage.experiment.map((e) => (
                  <tr key={e.variant} className="border-t border-white/8">
                    <td className="py-1.5">{e.variant === "top" ? "Top (quality)" : "Newest"}</td>
                    <td className="py-1.5 text-right tabular-nums">{e.players}</td>
                    <td className="py-1.5 text-right tabular-nums">{e.views}</td>
                    <td className="py-1.5 text-right tabular-nums">{e.viewsPerPlayer}</td>
                    <td className="py-1.5 text-right tabular-nums">{e.lessLikeThis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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

/** One number for "is it working?", with the parts that make it up underneath. */
function PulseCard({ pulse }: { pulse: Pulse }) {
  const tone = pulse.band === "Healthy" ? "text-emerald-400" : pulse.band === "Building" ? "text-primary" : "text-destructive";
  const ring = pulse.band === "Healthy" ? "stroke-emerald-400" : pulse.band === "Building" ? "stroke-primary" : "stroke-destructive";
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <section className="grid gap-6 rounded-2xl border p-5 md:grid-cols-[180px_1fr]">
      <div className="flex flex-col items-center justify-center text-center">
        <svg viewBox="0 0 120 120" className="size-40 -rotate-90">
          <circle cx="60" cy="60" r={r} className="fill-none stroke-muted" strokeWidth="10" />
          <circle cx="60" cy="60" r={r} className={`fill-none ${ring}`} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pulse.score / 100)} />
        </svg>
        <div className="-mt-[6.5rem] mb-12">
          <p className="text-4xl font-semibold tabular-nums">{pulse.score}</p>
          <p className="text-xs text-muted-foreground">out of 100</p>
        </div>
        <p className={`text-sm font-semibold ${tone}`}>{pulse.band}</p>
        <p className="text-xs text-muted-foreground">FlicksPicks Pulse</p>
      </div>
      <div className="space-y-3">
        {pulse.parts.map((p) => (
          <div key={p.key} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <p className="font-medium">
                {p.label} <span className="text-xs font-normal text-muted-foreground">· {p.weight}%</span>
              </p>
              <p className="tabular-nums text-muted-foreground">{p.score === null ? "—" : p.score}</p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted/50">
              {p.score !== null && <div className="h-full rounded-full bg-primary/80" style={{ width: `${p.score}%` }} />}
            </div>
            <p className="text-xs text-muted-foreground">
              {p.value} · target {p.target}
            </p>
          </div>
        ))}
        <p className="pt-1 text-xs text-muted-foreground">
          Each part blends a rate (how well the people we have are doing) with a volume goal for the beta (how many people), capped at 100, then they&apos;re averaged by weight. Hype isn&apos;t measured yet, so its weight is shared by the
          rest. Targets are early guesses: tune them after the first real season.
        </p>
      </div>
    </section>
  );
}

function TopList({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="rounded-xl border p-4">
      <p className="mb-2 text-sm font-medium">{title}</p>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No data yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map(([label, n]) => (
            <li key={label} className="grid grid-cols-[1fr_auto] items-center gap-2 text-xs">
              <div className="relative overflow-hidden rounded bg-muted/30 px-2 py-1">
                <div className="absolute inset-y-0 left-0 bg-primary/25" style={{ width: `${(n / max) * 100}%` }} />
                <span className="relative">{label}</span>
              </div>
              <span className="tabular-nums text-muted-foreground">{n}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
