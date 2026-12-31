import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProjections } from "@/services/projections.service";
import { isPremium } from "@/services/premium.service";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { startSitTips, FREE_TIPS } from "@/utils/start-sit";
import { cn } from "@/lib/utils";
import { createAdminClient } from "@/lib/supabase/admin";
import { SCORING_BILLING_MAX, roleLabel, talentShare, type TalentRole } from "@/utils/talent";

type Props = { params: Promise<{ month: string }>; searchParams: Promise<{ show?: string }> };
type Show = "all" | "movie" | "actor" | "director";

/** One row of the mixed board: a movie, or an actor or director projected from this month's movies. */
interface Row {
  kind: "movie" | "actor" | "director";
  id: string;
  title: string;
  image: string | null;
  points: number;
  sub: string;
  href: string;
  why: string[];
}

/** Actors and directors with movies opening this month, projected from those movies' points. */
async function talentRows(list: Array<{ movie_id: string; title: string; points: number }>): Promise<Row[]> {
  if (!list.length) return [];
  const pts = new Map(list.map((p) => [p.movie_id, p]));
  const { data } = await createAdminClient()
    .from("movie_credits")
    .select("person_id, role, billing, movie_id, people(name, profile_url)")
    .in("movie_id", list.map((p) => p.movie_id))
    .lte("billing", SCORING_BILLING_MAX)
    .limit(2000);
  type C = { person_id: string; role: TalentRole; billing: number; movie_id: string; people: { name: string; profile_url: string | null } | null };
  const byKey = new Map<string, Row & { parts: string[] }>();
  for (const c of (data ?? []) as unknown as C[]) {
    const m = pts.get(c.movie_id);
    const share = talentShare(c.role, c.billing);
    if (!m || !c.people || !share) continue;
    const key = `${c.role}:${c.person_id}`;
    const r = byKey.get(key) ?? { kind: c.role, id: key, title: c.people.name, image: c.people.profile_url, points: 0, sub: "", href: `/talent/${c.person_id}`, why: [], parts: [] };
    r.points += share * m.points;
    r.parts.push(`${roleLabel(c.role, c.billing)} in ${m.title}`);
    byKey.set(key, r);
  }
  return [...byKey.values()].map(({ parts, ...r }) => ({ ...r, points: Math.round(r.points * 10) / 10, sub: `${r.kind === "actor" ? "Actor" : "Director"} · ${parts.join(", ")}`, why: [`Their share of ${parts.join(" and ")}.`] }));
}

const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const shift = (m: string, n: number) => {
  const d = new Date(`${m}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { month } = await params;
  return { title: /^\d{4}-\d{2}$/.test(month) ? `Projections · ${label(month)}` : "Projections" };
}

export default async function ProjectionsPage({ params, searchParams }: Props) {
  const { month } = await params;
  const sp = await searchParams;
  const show: Show = sp.show === "movie" || sp.show === "actor" || sp.show === "director" ? sp.show : "all";
  if (!/^\d{4}-\d{2}$/.test(month)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const end = new Date(`${shift(month, 1)}-01T00:00:00Z`);
  end.setUTCDate(0);
  const [list, premium] = await Promise.all([getProjections(`${month}-01`, end.toISOString().slice(0, 10)), isPremium(user?.id)]);
  const buzz = new Map(list.map((p) => [p.movie_id, Number(/#(\d+) in buzz/.exec(p.why[0] ?? "")?.[1] ?? 99)]));
  const tips = startSitTips(list.map((p) => ({ ...p, buzzRank: buzz.get(p.movie_id) ?? 99 })));
  const shown = premium ? tips : tips.slice(0, FREE_TIPS);
  // The board: movies, actors and directors together in projection order, or one kind at a time.
  const movieRows: Row[] = list.map((p) => ({ kind: "movie", id: p.movie_id, title: p.title, image: p.poster_url, points: p.points, sub: formatRelease(p.release_date), href: `/movies/${p.movie_id}`, why: p.why }));
  const talent = await talentRows(list).catch(() => [] as Row[]);
  const board = [...movieRows, ...talent]
    .filter((r) => show === "all" || r.kind === show)
    .sort((a, b) => b.points - a.points)
    .slice(0, 80);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="display-title text-3xl">Projections</h1>
          <p className="text-sm text-muted-foreground">Expected FlicksPoints for {label(month)} releases (first 4 weeks in theaters).</p>
        </div>
        <div className="flex items-center gap-1">
          <Link href={`/projections/${shift(month, -1)}`} className="rounded-full border p-1.5 hover:bg-accent" aria-label="Previous month">
            <ChevronLeft className="size-4" />
          </Link>
          <span className="w-32 text-center text-sm font-semibold">{label(month)}</span>
          <Link href={`/projections/${shift(month, 1)}`} className="rounded-full border p-1.5 hover:bg-accent" aria-label="Next month">
            <ChevronRight className="size-4" />
          </Link>
        </div>
      </header>

      <section id="start-sit" className="scroll-mt-24 space-y-3 rounded-2xl border p-4">
        <h2 className="text-lg font-bold">Start or sit: {label(month)}</h2>
        {tips.length === 0 && <p className="text-sm text-muted-foreground">Not enough releases on the calendar yet.</p>}
        <ul className="space-y-3">
          {shown.map((t) => (
            <li key={t.movie_id} className="space-y-0.5">
              <p className="font-semibold">
                <span
                  className={cn(
                    "mr-2 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                    t.kind === "start" ? "bg-primary/15 text-primary" : t.kind === "sleeper" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-300"
                  )}
                >
                  {t.kind}
                </span>
                <Link href={`/movies/${t.movie_id}`} className="hover:text-primary">
                  {t.headline}
                </Link>
              </p>
              <p className="text-sm text-muted-foreground">{t.body}</p>
            </li>
          ))}
        </ul>
        {!premium && tips.length > FREE_TIPS && (
          <p className="flex items-center gap-2 rounded-lg bg-amber-400/10 p-3 text-sm">
            <Lock className="size-4 text-amber-400" /> {tips.length - FREE_TIPS} more tips (sleepers and sits) with{" "}
            <Link href="/premium" className="font-semibold text-amber-400 hover:underline">
              Premium
            </Link>
            .
          </p>
        )}
      </section>

      <section className="space-y-3">
        <nav className="fp-pills" aria-label="Show">
          {(
            [
              ["all", "All"],
              ["movie", "Movies"],
              ["actor", "Actors"],
              ["director", "Directors"],
            ] as Array<[Show, string]>
          ).map(([k, l]) => (
            <Link key={k} href={k === "all" ? `/projections/${month}` : `/projections/${month}?show=${k}`} scroll={false} aria-current={show === k ? "page" : undefined} className="fp-pill">
              {l}
            </Link>
          ))}
        </nav>
        <div className="scoreboard overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b border-[#f5b942]/20">
                <th className="eyebrow w-10 p-2 text-[#f5b942]/80">#</th>
                <th className="eyebrow p-2 text-[#f5b942]/80">Name</th>
                <th className="eyebrow p-2 text-right text-[#f5b942]/80">Projected</th>
                <th className="eyebrow hidden p-2 text-[#f5b942]/80 md:table-cell">Why</th>
              </tr>
            </thead>
            <tbody>
              {board.map((r, i) => (
                <tr key={r.id} className="border-t border-white/6 align-top">
                  <td className="num p-2 text-lg text-muted-foreground">{i + 1}</td>
                  <td className="p-2">
                    <Link href={r.href} className="flex items-center gap-2 hover:text-primary">
                      {r.kind === "movie" ? (
                        <MiniPoster src={r.image} title={r.title} className="h-12 w-8 shrink-0" />
                      ) : r.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.image} alt="" className="size-10 shrink-0 rounded-full object-cover ring-1 ring-white/15" />
                      ) : (
                        <span className="size-10 shrink-0 rounded-full bg-white/10" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{r.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{r.sub}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="num p-2 text-right text-xl text-primary">{r.points.toFixed(1)}</td>
                  <td className="hidden max-w-sm p-2 text-xs text-muted-foreground md:table-cell">
                    {premium ? (
                      r.why.join(" ")
                    ) : (
                      <Link href="/premium" className="inline-flex items-center gap-1 text-amber-400/80 hover:text-amber-400">
                        <Lock className="size-3" /> Premium
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
              {board.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-4 text-muted-foreground">
                    {list.length === 0 ? "No releases on file for this month yet." : "Nothing here for this month."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-muted-foreground">Projections are estimates from buzz, genre history, budget and opening-weekend competition. They update as release dates and buzz change.</p>
    </div>
  );
}
