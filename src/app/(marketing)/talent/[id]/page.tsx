import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Star } from "lucide-react";
import { TalentFollowButton } from "@/components/talent/TalentFollowButton";
import { createClient } from "@/lib/supabase/server";
import { isFollowingTalent, getFollowerCount } from "@/services/talent-follows.service";
import { getTalentProfile, type FilmographyItem, type TalentCreditRow } from "@/services/talent-pages.service";
import { cn } from "@/lib/utils";
import { HallOfFameBadge, tierFrame, tierText } from "@/components/brand/HallOfFameBadge";
import { personHof } from "@/utils/hall-of-fame";

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await getTalentProfile((await params).id);
  return { title: p?.name ?? "Actor", description: p?.biography?.slice(0, 160) };
}

function fmtDate(iso: string | null, withYear = true) {
  return iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) })
    : "TBA";
}

function age(born: string, died: string | null) {
  const end = died ? new Date(`${died}T12:00:00`) : new Date();
  const b = new Date(`${born}T12:00:00`);
  let a = end.getFullYear() - b.getFullYear();
  if (end < new Date(end.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a;
}

/** First couple of sentences, for the summary above the fold. */
function summary(bio: string): { short: string; rest: string } {
  const sentences = bio.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+(\s|$)/g) ?? [bio];
  let short = "";
  for (const s of sentences) {
    if (short.length > 220) break;
    short += s;
  }
  return { short: short.trim(), rest: bio.slice(short.length).trim() };
}

/** An actor or director: who they are, what they're best at, and what they're worth in fantasy this season. */
export default async function TalentPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await getTalentProfile((await params).id);
  if (!p) notFound();
  const roleWord = p.primaryRole === "director" ? "Director" : "Actor";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [following, followers] = await Promise.all([isFollowingTalent(user?.id ?? null, p.tmdbId), getFollowerCount(p.tmdbId)]);
  const hof = personHof(p.name, p.primaryRole);
  const season = p.credits.filter((c) => c.inSeason);
  const bio = p.biography ? summary(p.biography) : null;
  const facts = [
    p.born && `Born ${fmtDate(p.born)}${p.died ? "" : ` (age ${age(p.born, null)})`}`,
    p.died && p.born && `Died ${fmtDate(p.died)} (age ${age(p.born, p.died)})`,
    p.birthplace && `From ${p.birthplace}`,
    p.movieCount > 0 && `${p.movieCount} movies${p.primaryRole === "director" ? " directed" : ""}`,
  ].filter(Boolean) as string[];

  return (
    <main className="pb-20">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-white/8">
        {p.profile_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.profile_url} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-20 blur-2xl" />
        )}
        <div className="absolute inset-0 bg-linear-to-t from-background via-background/70 to-background/40" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10 sm:flex-row sm:items-end sm:px-6 sm:py-14">
          <div className={cn("mx-auto aspect-[2/3] w-44 shrink-0 overflow-hidden rounded-2xl bg-white/5 shadow-2xl sm:mx-0 sm:w-52", hof ? tierFrame(hof.tier) : "ring-1 ring-white/10")}>
            {p.profile_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.profile_url} alt={p.name} className="size-full object-cover" />
            )}
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <Link href={`/talent/browse${p.primaryRole === "director" ? "?role=director" : ""}`} className="text-sm text-primary hover:underline">
              {roleWord}{p.rank ? ` · #${p.rank} most popular` : ""}
            </Link>
            {hof && <HallOfFameBadge entry={hof} className="mt-2" />}
            <h1 className={cn("mt-1 text-5xl font-semibold leading-tight sm:text-6xl", tierText(hof?.tier))}>{p.name}</h1>
            {facts.length > 0 && <p className="mt-3 text-sm text-muted-foreground">{facts.join(" · ")}</p>}
            {p.tmdbId && (
              <div className="mt-4">
                <TalentFollowButton
                  tmdbId={p.tmdbId}
                  name={p.name}
                  profileUrl={p.profile_url}
                  role={p.primaryRole}
                  following={following}
                  followers={followers}
                  signedIn={!!user}
                />
              </div>
            )}
            {bio && <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-foreground/85">{bio.short}</p>}
            {bio?.rest && (
              <details className="mt-2 max-w-2xl text-left">
                <summary className="cursor-pointer text-sm text-primary">Read full bio</summary>
                <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-muted-foreground">{bio.rest}</p>
              </details>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl space-y-12 px-4 pt-10 sm:px-6">
        {/* Fantasy */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Fantasy outlook</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={`${p.seasonYear} FlicksPoints`} value={p.seasonPoints.toFixed(1)} highlight />
            <Stat label="Released this season" value={String(p.releasedThisSeason)} />
            <Stat label="Still to come" value={String(p.upcomingThisSeason)} />
            <Stat label="FlicksPicks fan score" value={p.fanScore ? p.fanScore.avg.toFixed(1) : "—"} sub={p.fanScore ? `${p.fanScore.count} ratings` : "Not rated yet"} />
          </div>
          <p className="text-sm text-muted-foreground">
            {p.primaryRole === "director"
              ? "Directors earn a big share of their movie's FlicksPoints in its release month."
              : "Actors earn a share of a movie's points as the lead or co-lead. Supporting roles don't score."}{" "}
            {season.length === 0 && "No movies in this season's draft pool yet. "}
            <Link href="/how-to-play" className="text-primary hover:underline">How scoring works</Link>
          </p>
          {season.length > 0 && <SeasonGrid credits={season} />}
        </section>

        {p.upcoming.length > 0 && <FilmRow title="Coming up" items={p.upcoming} />}
        {p.knownFor.length > 0 && <FilmRow title="Known for" items={p.knownFor} />}
        {p.highestRated.length > 0 && <FilmRow title="Highest rated" items={p.highestRated} showRating />}
      </div>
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

function SeasonGrid({ credits }: { credits: TalentCreditRow[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
      {credits.map((c) => (
        <Link key={c.movieId + c.role} href={`/movies/${c.movieId}`} className="group">
          <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10 transition group-hover:ring-primary">
            {c.posterUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.posterUrl} alt={c.title} loading="lazy" className="size-full object-cover" />
            )}
            <span className="absolute right-1.5 top-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
              {c.talentPoints !== null ? `${c.talentPoints} pts` : c.released ? "Out · scoring soon" : c.share > 0 ? `Opens ${fmtDate(c.releaseDate, false)}` : "No score"}
            </span>
          </div>
          <p className="mt-1.5 line-clamp-1 text-sm font-semibold">{c.title}</p>
          <p className="text-xs text-muted-foreground">{c.roleLabel} · earns {Math.round(c.share * 100)}%</p>
        </Link>
      ))}
    </div>
  );
}

function FilmRow({ title, items, showRating }: { title: string; items: FilmographyItem[]; showRating?: boolean }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
        {items.map((m) => {
          const card = (
            <>
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10 transition group-hover:ring-primary">
                {m.posterUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.posterUrl} alt={m.title} loading="lazy" className="size-full object-cover" />
                )}
                {showRating && (
                  <span className="absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-bold">
                    <Star className="size-3 fill-primary text-primary" /> {m.rating.toFixed(1)}
                  </span>
                )}
              </div>
              <p className="mt-1.5 line-clamp-1 text-sm font-semibold">{m.title}</p>
              <p className="line-clamp-1 text-xs text-muted-foreground">{[m.year, m.role].filter(Boolean).join(" · ")}</p>
            </>
          );
          return m.href ? (
            <Link key={m.tmdbId} href={m.href} className="group w-32 shrink-0 snap-start sm:w-36">{card}</Link>
          ) : (
            <div key={m.tmdbId} className="group w-32 shrink-0 snap-start sm:w-36">{card}</div>
          );
        })}
      </div>
    </section>
  );
}
