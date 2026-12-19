import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPublicProfile, getUserRatings, getMovieScores } from "@/services/ratings.service";
import { FollowButton } from "@/components/ratings/FollowButton";
import { ScoreBadge } from "@/components/ratings/ScoreBadge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; sort?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (id === "me") return { title: "Your ratings" };
  const p = await getPublicProfile(id, null);
  return { title: p ? `${p.display_name}'s ratings` : "Profile" };
}

const TABS = [
  { key: "movie", label: "Movies" },
  { key: "actor", label: "Actors" },
  { key: "director", label: "Directors" },
] as const;

export default async function UserPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab = "movie", sort = "score" } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (id === "me") redirect(user ? `/u/${user.id}` : "/login");

  const profile = await getPublicProfile(id, user?.id ?? null);
  if (!profile) notFound();
  const all = await getUserRatings(id);
  const role = TABS.some((t) => t.key === tab) ? tab : "movie";
  let list = all.filter((r) => r.role === role);
  if (sort === "recent") list = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const site = await getMovieScores(list.filter((r) => r.role === "movie").map((r) => r.movie.id));
  const counts = Object.fromEntries(TABS.map((t) => [t.key, all.filter((r) => r.role === t.key).length]));
  const movies = all.filter((r) => r.role === "movie");
  const avg = movies.length ? movies.reduce((n, r) => n + r.score, 0) / movies.length : null;
  const isMe = user?.id === id;
  const initials = profile.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  const qs = (t: string, s: string) => `/u/${id}?tab=${t}${s === "recent" ? "&sort=recent" : ""}`;

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 pb-16 pt-8">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar className="size-16">
          <AvatarImage src={profile.avatar_url ?? undefined} />
          <AvatarFallback className="text-xl">{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{profile.display_name}</h1>
          {profile.bio && <p className="text-sm text-muted-foreground">{profile.bio}</p>}
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{movies.length}</span> movies rated ·{" "}
            <span className="font-medium text-foreground">{profile.followers}</span> followers ·{" "}
            <span className="font-medium text-foreground">{profile.following}</span> following
            {avg != null && (
              <>
                {" · "}averages <span className={cn("font-medium", scoreTone(avg))}>{formatScore(avg)}</span>
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {isMe ? (
            <Link href="/wrapped" className="rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary/60">
              My Wrapped
            </Link>
          ) : user ? (
            <FollowButton userId={id} following={profile.viewerFollows} />
          ) : null}
        </div>
      </header>

      <nav className="flex flex-wrap items-center gap-1 border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={qs(t.key, sort)}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-medium", role === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label} <span className="text-xs text-muted-foreground">{counts[t.key]}</span>
          </Link>
        ))}
        <div className="ml-auto flex gap-2 pb-1 text-xs">
          <Link href={qs(role, "score")} className={sort !== "recent" ? "font-semibold" : "text-muted-foreground"}>Ranked</Link>
          <Link href={qs(role, "recent")} className={sort === "recent" ? "font-semibold" : "text-muted-foreground"}>Recent</Link>
        </div>
      </nav>

      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {isMe ? "Nothing rated yet. Open any released movie and give it a score." : "Nothing rated here yet."}
        </p>
      ) : (
        <ol className="space-y-2">
          {list.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2">
              {sort !== "recent" && <span className="w-7 text-right text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>}
              {(r.person?.profile_url ?? r.movie.poster_url) ? (
                <Image
                  src={(r.role === "movie" ? r.movie.poster_url : r.person?.profile_url) ?? r.movie.poster_url!}
                  alt=""
                  width={40}
                  height={60}
                  className={cn("shrink-0 object-cover", r.role === "movie" ? "h-15 w-10 rounded" : "size-10 rounded-full")}
                  unoptimized
                />
              ) : (
                <span className="h-15 w-10 shrink-0 rounded bg-muted" />
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/movies/${r.movie.id}`} className="block truncate text-sm font-medium hover:underline">
                  {r.role === "movie" ? r.movie.title : r.person?.name}
                </Link>
                <p className="truncate text-xs text-muted-foreground">
                  {r.role === "movie" ? r.movie.release_date?.slice(0, 4) : `in ${r.movie.title}`}
                  {r.review && <> · &ldquo;{r.review}&rdquo;</>}
                </p>
              </div>
              {r.role === "movie" && site.get(r.movie.id) && (
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  site <ScoreBadge avg={site.get(r.movie.id)!.avg} />
                </span>
              )}
              <span className={cn("w-12 text-right text-lg font-bold tabular-nums", scoreTone(r.score))}>{formatScore(r.score)}</span>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
