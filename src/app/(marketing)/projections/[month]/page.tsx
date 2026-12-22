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

type Props = { params: Promise<{ month: string }> };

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

export default async function ProjectionsPage({ params }: Props) {
  const { month } = await params;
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

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Projections</h1>
          <p className="text-sm text-muted-foreground">Expected fantasy points for {label(month)} releases (first 4 weeks in theaters).</p>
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

      <section className="overflow-hidden rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-10 p-2">#</th>
              <th className="p-2">Movie</th>
              <th className="p-2 text-right">Projected</th>
              <th className="hidden p-2 md:table-cell">Why</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, 60).map((p) => (
              <tr key={p.movie_id} className="border-t align-top">
                <td className="p-2 font-bold tabular-nums text-muted-foreground">{p.rank}</td>
                <td className="p-2">
                  <Link href={`/movies/${p.movie_id}`} className="flex items-center gap-2 hover:text-primary">
                    <MiniPoster src={p.poster_url} title={p.title} className="h-12 w-8 shrink-0" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.title}</span>
                      <span className="block text-xs text-muted-foreground">{formatRelease(p.release_date)}</span>
                    </span>
                  </Link>
                </td>
                <td className="p-2 text-right text-base font-bold tabular-nums">{p.points.toFixed(1)}</td>
                <td className="hidden max-w-sm p-2 text-xs text-muted-foreground md:table-cell">
                  {premium ? (
                    p.why.join(" ")
                  ) : (
                    <Link href="/premium" className="inline-flex items-center gap-1 text-amber-400/80 hover:text-amber-400">
                      <Lock className="size-3" /> Premium
                    </Link>
                  )}
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={4} className="p-4 text-muted-foreground">
                  No releases on file for this month yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted-foreground">Projections are estimates from buzz, genre history, budget and opening-weekend competition. They update as release dates and buzz change.</p>
    </div>
  );
}
