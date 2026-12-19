import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTalentProfile } from "@/services/talent-pages.service";
import { cn } from "@/lib/utils";

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await getTalentProfile((await params).id);
  return { title: p?.name ?? "Actor" };
}

function fmtDate(iso: string | null) {
  return iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "TBA";
}

/** One actor or director: fantasy points this season, best movie, and every credit we track. */
export default async function TalentPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await getTalentProfile((await params).id);
  if (!p) notFound();
  const roleWord = p.primaryRole === "director" ? "Director" : "Actor";
  const season = p.credits.filter((c) => c.inSeason);
  const other = p.credits.filter((c) => !c.inSeason);

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-4 pb-16 pt-8 sm:px-6">
      <Link href={`/talent?role=${p.primaryRole}`} className="text-sm text-muted-foreground hover:text-foreground">← All {roleWord.toLowerCase()}s</Link>

      <header className="flex flex-col items-center gap-6 sm:flex-row sm:items-end">
        <div className="size-40 shrink-0 overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10">
          {p.profile_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.profile_url.replace("/w185/", "/h632/")} alt={p.name} className="size-full object-cover" />
          )}
        </div>
        <div className="text-center sm:text-left">
          <p className="text-sm text-primary">{roleWord}{p.rank ? ` · #${p.rank} most popular` : ""}</p>
          <h1 className="text-5xl font-semibold">{p.name}</h1>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={`${p.seasonYear} fantasy points`} value={p.seasonPoints.toFixed(1)} highlight />
        <Stat label="Released this season" value={String(p.releasedThisSeason)} />
        <Stat label="Still to come" value={String(p.upcomingThisSeason)} />
        <Stat label="Fan score" value={p.fanScore ? p.fanScore.avg.toFixed(1) : "—"} sub={p.fanScore ? `${p.fanScore.count} ratings` : "Not rated yet"} />
      </section>

      <p className="text-sm text-muted-foreground">
        {p.primaryRole === "director"
          ? "Directors earn 50% of their movie's fantasy points in its release month."
          : "Actors earn 50% of a movie's fantasy points as the lead and 30% as the co-lead. Supporting roles don't score."}{" "}
        <Link href="/how-to-play" className="text-primary hover:underline">How scoring works</Link>
      </p>

      {season.length > 0 && <CreditGrid title={`${p.seasonYear} season`} credits={season} />}
      {other.length > 0 && <CreditGrid title="Other movies we track" credits={other} />}
    </main>
  );
}

function Stat({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-2xl p-4", highlight ? "bg-primary text-primary-foreground" : "bg-card ring-1 ring-white/8")}>
      <p className="font-[family-name:var(--font-display)] text-3xl font-semibold tabular-nums">{value}</p>
      <p className={cn("mt-1 text-xs", highlight ? "opacity-80" : "text-muted-foreground")}>{label}</p>
      {sub && <p className={cn("text-[11px]", highlight ? "opacity-70" : "text-muted-foreground")}>{sub}</p>}
    </div>
  );
}

function CreditGrid({ title, credits }: { title: string; credits: Awaited<ReturnType<typeof getTalentProfile>> extends infer T ? T extends { credits: infer C } ? C : never : never }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
        {credits.map((c) => (
          <Link key={c.movieId + c.role} href={`/movies/${c.movieId}`} className="group">
            <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10 transition group-hover:ring-primary">
              {c.posterUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.posterUrl} alt={c.title} loading="lazy" className="size-full object-cover" />
              )}
              <span className="absolute right-1.5 top-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                {c.talentPoints !== null ? `${c.talentPoints} pts` : c.share > 0 ? "Upcoming" : "No score"}
              </span>
            </div>
            <p className="mt-1.5 line-clamp-1 text-sm font-semibold">{c.title}</p>
            <p className="text-xs text-muted-foreground">{c.roleLabel} · {fmtDate(c.releaseDate)}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
