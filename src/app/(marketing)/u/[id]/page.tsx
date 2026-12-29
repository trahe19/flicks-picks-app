import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { Crown, Lock, Music2, Trophy } from "lucide-react";
import { getMusicPrefs } from "@/services/music.service";
import { getSoundtrack } from "@/services/soundtrack.service";
import { ThemeMusic } from "@/components/ratings/ThemeMusic";
import { createClient } from "@/lib/supabase/server";
import { getPublicProfile, getUserRatings, getMovieScores, type UserRating } from "@/services/ratings.service";
import { getWatchlist, getWatched, getTopFour, type LibraryMovie } from "@/services/library.service";
import { getCareer, monthShort } from "@/services/career.service";
import { getPredictor } from "@/services/predictions.service";
import { getFollowedTalent } from "@/services/talent-follows.service";
import { getArcadeStats, getArcadeBadges, getPlayedDays, type BadgeGame } from "@/services/arcade-stats.service";
import { StreakText } from "@/components/arcade/StreakText";
import { PremiumBadge } from "@/components/premium/PremiumBadge";
import { CofounderBadge } from "@/components/premium/CofounderBadge";
import { InviteFriendsButton } from "@/components/profile/InviteFriendsButton";
import { CertifiedBadge } from "@/components/critic/CertifiedBadge";
import { CertifiedChecklist } from "@/components/critic/CertifiedChecklist";
import { getCertification } from "@/services/certified.service";
import { getLists } from "@/services/lists.service";
import { getProfileLobbyPosts, type ArcadePost } from "@/services/lobby.service";
import { PostBar } from "@/components/templates/PostBar";
import { DeletePost } from "@/components/lobby/DeletePost";
import { DeleteListButton } from "@/components/lists/DeleteListButton";
import { FollowButton } from "@/components/ratings/FollowButton";
import { RatingSocial } from "@/components/ratings/RatingSocial";
import { canSeeRatings, getRatingSocial } from "@/services/social.service";
import { ScoreBadge } from "@/components/ratings/ScoreBadge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (id === "me") return { title: "Your profile" };
  const p = await getPublicProfile(id, null);
  return { title: p ? `${p.display_name} on FlicksPicks` : "Profile" };
}

const TABS = [
  { key: "posts", label: "Posts" },
  { key: "ranked", label: "Ranked" },
  { key: "watched", label: "Watched" },
  { key: "watchlist", label: "Watchlist" },
  { key: "lists", label: "Lists" },
  { key: "actor", label: "Actors" },
  { key: "director", label: "Directors" },
] as const;

function Poster({ m, className }: { m: LibraryMovie | UserRating["movie"] | null; className?: string }) {
  if (!m) return <div className={cn("aspect-[2/3] rounded-lg border border-dashed border-white/15", className)} />;
  return (
    <Link href={`/movies/${m.id}`} className={cn("block overflow-hidden rounded-lg ring-1 ring-white/10 transition hover:ring-primary/60", className)} title={m.title}>
      {m.poster_url ? (
        <Image src={m.poster_url} alt={m.title} width={200} height={300} className="aspect-[2/3] w-full object-cover" unoptimized />
      ) : (
        <div className="flex aspect-[2/3] items-center justify-center bg-muted p-2 text-center text-xs">{m.title}</div>
      )}
    </Link>
  );
}

function Stat({ label, value, sub, gold }: { label: string; value: string; sub?: ReactNode; gold?: boolean }) {
  return (
    // Open numbers with a hairline on the left, no boxes.
    <div className="border-l border-white/10 pl-3">
      {gold && (
        <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-foreground">
          <Trophy className="size-3" /> Top 10%
        </span>
      )}
      <p className={gold ? "text-xl font-bold tabular-nums text-primary" : "text-xl font-bold tabular-nums"}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {sub && <p className="truncate text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export default async function UserPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab: rawTab = "posts" } = await searchParams;
  const tab = rawTab === "diary" ? "posts" : rawTab;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (id === "me") redirect(user ? `/u/${user.id}${tab !== "posts" ? `?tab=${tab}` : ""}` : "/login");

  const isMe = user?.id === id;
  const viewer = user?.id ?? null;
  // Everything this page needs, started together instead of one after another (the profile used
  // to take ~8 back-to-back trips to the database). The tab data is thrown away if the profile is
  // private to this visitor.
  const quiet = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const tabData = Promise.all([
    getUserRatings(id),
    getWatchlist(id),
    getTopFour(id),
    getCareer(id),
    getPredictor(id),
    getLists(id, viewer),
    isMe ? getFollowedTalent(id) : Promise.resolve([]),
    getArcadeStats(id),
    quiet(getArcadeBadges(id), [] as BadgeGame[]),
    quiet(getPlayedDays(id), [] as string[]),
    quiet(getWatched(id), [] as LibraryMovie[]),
  ]);
  void tabData.catch(() => {});
  const lobbyData = quiet(getProfileLobbyPosts(id, viewer), [] as ArcadePost[]);
  const [profile, ownerMusic, viewerMusic, cert, allowed] = await Promise.all([
    getPublicProfile(id, viewer),
    getMusicPrefs(id),
    getMusicPrefs(viewer),
    getCertification(id),
    canSeeRatings(id, viewer),
  ]);
  if (!profile) notFound();
  // Their profile theme (a soundtrack), played if the visitor hasn't turned autoplay off.
  const initials = profile.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  const header = (
    <header className="space-y-4 sm:flex sm:items-center sm:gap-4 sm:space-y-0">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <Avatar className="size-16 shrink-0 sm:size-20">
          <AvatarImage src={profile.avatar_url ?? undefined} className="object-cover" />
          <AvatarFallback className="text-2xl">{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          {/* Your username is the headline; your name sits under it. */}
          <h1 className="text-2xl font-semibold leading-tight [overflow-wrap:anywhere] sm:text-3xl">{profile.username ? `@${profile.username}` : profile.display_name}</h1>
          {profile.username && profile.display_name && profile.display_name !== profile.username && (
            <p className="text-sm font-medium text-muted-foreground [overflow-wrap:anywhere]">{profile.display_name}</p>
          )}
          {(profile.isCofounder || profile.isPremium || cert.certified) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {cert.certified && <CertifiedBadge />}
              {profile.isCofounder && <CofounderBadge />}
              {profile.isPremium && <PremiumBadge />}
            </div>
          )}
          {profile.bio && <p className="mt-1 text-sm text-muted-foreground">{profile.bio}</p>}

          <p className="mt-1 text-sm text-muted-foreground">
            <Link href={`/u/${id}/followers`} className="hover:text-foreground">
              <span className="font-medium text-foreground">{profile.followers}</span> follower{profile.followers === 1 ? "" : "s"}
            </Link>
            {" · "}
            <Link href={`/u/${id}/following`} className="hover:text-foreground">
              <span className="font-medium text-foreground">{profile.following}</span> following
            </Link>
          </p>
        </div>
      </div>
      {isMe ? (
        <div className="flex gap-2 sm:shrink-0">
          <Link href="/profile" className="flex-1 rounded-md border px-3 py-1.5 text-center text-sm font-medium hover:border-primary/60 sm:flex-none">
            Edit profile
          </Link>
          <InviteFriendsButton userId={id} className="flex-1 sm:flex-none" />
        </div>
      ) : user ? (
        <div className="sm:shrink-0">
          <FollowButton userId={id} following={profile.viewerFollows} />
        </div>
      ) : null}
    </header>
  );

  if (!allowed) {
    return (
      <main className="mx-auto max-w-4xl space-y-8 px-4 pb-16 pt-8">
        {header}
        <div className="flex items-start gap-3 rounded-xl border p-6 text-muted-foreground">
          <Lock className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium text-foreground">This profile is friends only.</p>
            <p className="text-sm">
              {profile.viewerFollows
                ? "You follow them. Once they follow you back, you'll see their ratings."
                : "Friends follow each other. Follow them, and once they follow back you'll see their ratings."}
            </p>
          </div>
        </div>
      </main>
    );
  }

  const [all, watchlist, topFour, career, calls, lists, talent, arcade, badges, playedDays, watched] = await tabData;
  const year = new Date().getUTCFullYear();
  const movies = all.filter((r) => r.role === "movie");
  const thisYear = movies.filter((r) => r.created_at.startsWith(String(year)) || r.created_at.startsWith(String(year - 1) + "-12"));
  const active = TABS.some((t) => t.key === tab) ? tab : "posts";
  let list: UserRating[] = [];
  // Posts: every rating (movies and actor/director performances), newest first.
  if (active === "posts") list = all.filter((r) => r.in_feed !== false).sort((a, b) => b.created_at.localeCompare(a.created_at));
  else if (active === "ranked") list = movies;
  else if (active === "actor" || active === "director") list = all.filter((r) => r.role === active);
  // Site scores, likes/comments and their Lobby posts, together. Posts also include what they shared
  // to the Lobby: clips, Studio edits, recasts, Arcade results.
  const [site, social, lobbyAll] = await Promise.all([
    getMovieScores(movies.map((r) => r.movie.id)),
    getRatingSocial(list.slice(0, 150).map((r) => r.id), viewer),
    lobbyData,
  ]);
  const lobby: ArcadePost[] = active === "posts" || active === "lists" ? lobbyAll : [];
  const templatePosts = lobby.filter((p) => p.game === "list");
  const grid: Array<{ at: string; rating?: UserRating; post?: ArcadePost }> = [
    ...list.map((r) => ({ at: r.created_at, rating: r })),
    ...lobby.map((p) => ({ at: p.at, post: p })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  // Profile soundtrack: the songs they picked, in order. With none picked, the main song from their
  // older theme movie or their No. 1.
  let themeTracks: Array<{ src: string; title: string; artwork: string | null }> = ownerMusic.themeSongs.map((x) => ({
    src: x.preview,
    title: `${x.name} · ${x.movie_title}`,
    artwork: x.artwork,
  }));
  let themeLink: { href: string; label: string } | null = ownerMusic.themeSongs.length
    ? { href: `/movies/${ownerMusic.themeSongs[0].movie_id}`, label: ownerMusic.themeSongs.length > 1 ? `${ownerMusic.themeSongs.length}-song soundtrack` : ownerMusic.themeSongs[0].movie_title }
    : null;
  if (!themeTracks.length) {
    // Both looked up at once, and never allowed to hold the page up for long.
    const soundtrackOf = (mid: string) => Promise.race([getSoundtrack(mid).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1200))]);
    const mids = [...new Set([ownerMusic.themeMovieId, topFour[0]?.id].filter((x): x is string => !!x))];
    const found = await Promise.all(mids.map(soundtrackOf));
    for (const [n, mid] of mids.entries()) {
      const s = found[n];
      if (s?.preview_url) {
        themeTracks = [{ src: s.preview_url, title: s.track_name ?? s.album_name ?? "Soundtrack", artwork: s.artwork_url }];
        themeLink = { href: `/movies/${mid}`, label: s.album_name ?? "soundtrack" };
        break;
      }
    }
  }


  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 pb-16 pt-8">
      {themeTracks.length > 0 && <ThemeMusic autoplay={viewerMusic.autoplay} tracks={themeTracks} />}
      {header}
      {themeLink && (
        <Link href={themeLink.href} className="-mt-5 inline-flex max-w-full items-center gap-1.5 text-xs text-primary hover:underline">
          <Music2 className="size-3.5 shrink-0" /> <span className="truncate">Soundtrack: {themeLink.label}</span>
        </Link>
      )}
      {isMe && !profile.isPublic && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><Lock className="size-3.5" /> Your profile is friends only: just people you follow back can see your ratings. Change it in Edit profile.</p>
      )}

      {isMe && <CertifiedChecklist cert={cert} />}

      {/* Top Four */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Top four</h2>
          {isMe && <Link href="/profile#top-four" className="text-xs text-primary hover:underline">Pick yours</Link>}
        </div>
        {topFour.some(Boolean) || isMe ? (
          <div className="space-y-3">
            {/* No. 1, crowned */}
            <div className="mx-auto w-44 sm:w-52">
              <div className="relative">
                <Crown className="absolute -top-5 left-1/2 z-10 size-9 -translate-x-1/2 fill-amber-300 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]" />
                <div className="rounded-xl bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 p-[3px] shadow-[0_0_40px_rgba(251,191,36,0.35)]">
                  <Poster m={topFour[0]} className="rounded-[10px] ring-0" />
                </div>
                <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-amber-200 to-amber-400 px-3 py-0.5 text-xs font-black uppercase tracking-widest text-amber-950 shadow">No. 1</span>
              </div>
              {topFour[0] && <p className="mt-5 truncate text-center text-sm font-semibold">{topFour[0].title}</p>}
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {topFour.slice(1).map((m, i) => (
                <div key={i} className="relative">
                  <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-black/75 px-1.5 text-[10px] font-bold text-white">{i + 2}</span>
                  <Poster m={m} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No favorites picked yet.</p>
        )}
      </section>

      {isMe && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Actors & directors you follow</h2>
            <Link href={talent.length ? "/following" : "/talent"} className="text-xs text-primary hover:underline">{talent.length ? "Their upcoming movies" : "Find people to follow"}</Link>
          </div>
          {talent.length ? (
            <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
              {talent.map((p) => (
                <Link key={p.tmdbId} href={`/talent/${p.tmdbId}`} className="group w-16 shrink-0 text-center">
                  <div className="mx-auto size-14 overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10 transition group-hover:ring-primary">
                    {p.profileUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.profileUrl} alt="" loading="lazy" className="size-full object-cover" />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-tight">{p.name}</p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Follow actors and directors from their pages to track their next movies.</p>
          )}
        </section>
      )}

      {/* Trophy case + fantasy career */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Trophy case</h2>
        <div className="flex flex-wrap gap-2">
          {career.cups.map((c, i) => (
            <span key={`c${i}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-sm font-medium text-primary" title={`${c.guild}, ${c.season}`}>
              <Trophy className="size-4" /> Flicks Cup · {c.guild} {c.season}
            </span>
          ))}
          {career.razzies.map((r, i) => (
            <span key={`r${i}`} className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-sm font-medium" title={`${r.guild}, ${r.season}`}>
              Razzie · {r.guild} {r.season}
            </span>
          ))}
          {career.challenge.best && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-sm">Best Monthly Challenge finish: #{career.challenge.best}</span>
          )}
          {calls.badges.map((b) => (
            <span key={b.key} title={b.description} className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 px-3 py-1 text-sm font-medium text-primary">
              {b.label}
            </span>
          ))}
          {!career.cups.length && !career.razzies.length && !career.challenge.best && !calls.badges.length && (
            <p className="text-sm text-muted-foreground">No hardware yet. Win your guild to earn the Flicks Cup.</p>
          )}
        </div>
        {/* Only once there's something to show; until then the line above says how to earn it. */}
        {(career.cups.length > 0 || career.bestMonth || career.bestPick) && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Stat
            label="Flicks Cups"
            value={String(career.cups.length)}
            sub={[`${career.guilds} guild${career.guilds === 1 ? "" : "s"}`, career.razzies.length ? `${career.razzies.length} Razzie${career.razzies.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}
          />
          {career.bestMonth && <Stat label="Best month" value={career.bestMonth.points.toFixed(1)} sub={`${monthShort(career.bestMonth.month)} ${career.bestMonth.season} · ${career.bestMonth.guild}`} />}
          {career.bestPick && <Stat label="Best pick ever" value={career.bestPick.points.toFixed(1)} sub={career.bestPick.title} />}
        </div>
        )}

        {career.bestSteal && (
          <p className="text-sm text-muted-foreground">
            Best draft steal: <span className="font-medium text-foreground">{career.bestSteal.title}</span>, a round {career.bestSteal.round} pick that scored {career.bestSteal.points.toFixed(1)}.
          </p>
        )}
      </section>

      {/* Arcade stats */}
      {(arcade.monthly.accuracy !== null || arcade.goat.accuracy !== null || arcade.quiz.accuracy !== null || (arcade.boxOffice.accuracy !== null && !!arcade.boxOffice.scored) || arcade.frames.played + arcade.grid.played + arcade.hilo.played > 0) && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Arcade stats</h2>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {arcade.monthly.accuracy !== null && <Stat
              label="Monthly Challenge accuracy"
              gold={badges.includes("monthly")}
              value={arcade.monthly.accuracy !== null ? `${arcade.monthly.accuracy}%` : "—"}
              sub={arcade.monthly.entries ? `of the best lineup · ${arcade.monthly.entries} month${arcade.monthly.entries === 1 ? "" : "s"}` : "No finished months yet"}
            />}
            {arcade.goat.accuracy !== null && <Stat
              label="GOAT Draft accuracy"
              gold={badges.includes("goat")}
              value={`${Math.round(arcade.goat.accuracy)}%`}
              sub={
                <>
                  {`over ${arcade.goat.accuracyDays} day${arcade.goat.accuracyDays === 1 ? "" : "s"} · `}
                  <StreakText days={playedDays} own={isMe} />
                </>
              }
            />}
            {arcade.quiz.accuracy !== null && <Stat
              label="Movie Quiz accuracy"
              gold={badges.includes("quiz")}
              value={arcade.quiz.accuracy !== null ? `${arcade.quiz.accuracy}%` : "—"}
              sub={arcade.quiz.days ? `over ${arcade.quiz.days} day${arcade.quiz.days === 1 ? "" : "s"}` : "Not played yet"}
            />}
            {arcade.boxOffice.accuracy !== null && !!arcade.boxOffice.scored && <Stat
              label="Box Office Call accuracy"
              gold={badges.includes("boxOffice")}
              value={arcade.boxOffice.accuracy !== null && arcade.boxOffice.scored ? `${arcade.boxOffice.accuracy.toFixed(1)}%` : "—"}
              sub={arcade.boxOffice.scored ? `${arcade.boxOffice.scored} scored call${arcade.boxOffice.scored === 1 ? "" : "s"}${arcade.boxOffice.rank ? ` · #${arcade.boxOffice.rank} of ${arcade.boxOffice.players}` : ""}` : arcade.boxOffice.calls ? `${arcade.boxOffice.calls} waiting on openings` : "No calls yet"}
            />}
            {arcade.frames.winPct !== null && <Stat
              label="Frame by Frame solved"
              value={`${arcade.frames.winPct}%`}
              sub={`${arcade.frames.played} day${arcade.frames.played === 1 ? "" : "s"}${arcade.frames.avgGuesses !== null ? ` · ${arcade.frames.avgGuesses} guesses on average` : ""}`}
            />}
            {arcade.grid.avgSquares !== null && <Stat
              label="Movie Grid average"
              value={`${arcade.grid.avgSquares} of 9`}
              sub={`over ${arcade.grid.played} day${arcade.grid.played === 1 ? "" : "s"}`}
            />}
            {arcade.hilo.best !== null && <Stat
              label="Higher or Lower best"
              value={String(arcade.hilo.best)}
              sub={`${arcade.hilo.avg} on average · ${arcade.hilo.played} day${arcade.hilo.played === 1 ? "" : "s"}`}
            />}
          </div>
        </section>
      )}

      {/* Ratings, diary, watchlist */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Movies</h2>
          <p className="text-xs text-muted-foreground">{thisYear.length} rated this year · {watched.length} watched · {watchlist.length} on watchlist</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-b">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/u/${id}?tab=${t.key}`}
              className={cn("-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium", active === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {isMe && (active === "posts" || active === "lists") && <PostBar />}

        {active === "lists" ? (
          <div className="space-y-2">
            {isMe && (
              <div className="flex flex-wrap gap-2">
                <Link href="/lists/new" className="inline-block rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent">
                  + Saved list
                </Link>
              </div>
            )}
            {templatePosts.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {templatePosts.map((p) => (
                  <LobbyTile key={p.id} p={p} mine={isMe} />
                ))}
              </div>
            )}
            {lists.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {lists.map((l) => (
                  <li key={l.id}>
                    <div className="flex items-center gap-1 rounded-xl bg-muted/30 pr-1 hover:ring-1 hover:ring-primary/50">
                    <Link href={`/lists/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3 p-2">
                      <span className="flex -space-x-4">
                        {l.posters.map((src, i) => (
                          <Image key={i} src={src} alt="" width={36} height={54} unoptimized className="h-14 w-9 rounded object-cover ring-2 ring-background" />
                        ))}
                        {!l.posters.length && <span className="h-14 w-9 rounded bg-muted" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{l.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {l.count} movie{l.count === 1 ? "" : "s"}
                          {!l.is_public && " · Private"}
                        </span>
                      </span>
                    </Link>
                    {isMe && <DeleteListButton id={l.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            ) : templatePosts.length ? null : (
              <p className="text-sm text-muted-foreground">{isMe ? "Make a tier list, a top 10 or a saved list of anything you like." : "No lists yet."}</p>
            )}
          </div>
        ) : active === "watched" ? (
          watched.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {watched.map((m) => <Poster key={m.id} m={m} />)}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{isMe ? "Nothing yet. Rate a movie or tap Mark watched on its page." : "Nothing watched yet."}</p>
          )
        ) : active === "watchlist" ? (
          watchlist.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {watchlist.map((m) => <Poster key={m.id} m={m} />)}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{isMe ? "Nothing saved. Tap Log, find a movie and hit Watchlist." : "Nothing on the watchlist."}</p>
          )
        ) : active === "posts" && grid.length > 0 ? (
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {grid.map(({ rating, post }) => {
              if (post) return <LobbyTile key={post.id} p={post} mine={isMe} />;
              const r = rating!;
              const s = social.get(r.id);
              // The still picked for the post fills the tile; otherwise a performance shows the
              // person and a movie its poster.
              const perf = r.role !== "movie" && r.role !== "soundtrack" && r.person;
              const img = r.still_url ?? (perf ? (r.person!.profile_url ?? r.movie.poster_url) : r.movie.poster_url);
              const label = perf ? `${r.person!.name} in ${r.movie.title}` : r.role === "soundtrack" ? `Soundtrack of ${r.movie.title}` : r.movie.title;
              const kicker = r.role === "director" ? "Director" : perf ? "Performance" : r.role === "soundtrack" ? "Soundtrack" : null;
              return (
                <div key={r.id} data-post className="relative">
                <Link href={`/r/${r.id}`} className="group relative block overflow-hidden rounded-lg bg-muted" title={label}>
                  {img ? (
                    <Image src={img} alt={label} width={240} height={360} className={cn("aspect-[2/3] w-full object-cover transition duration-300 group-hover:scale-105", r.still_url && "object-[center_35%]")} unoptimized />
                  ) : (
                    <div className="flex aspect-[2/3] items-center justify-center p-2 text-center text-xs">{label}</div>
                  )}
                  <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 backdrop-blur-sm">
                    <span className={cn("text-sm font-black tabular-nums", scoreTone(r.score))}>{formatScore(r.score)}</span>
                  </span>
                  <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 via-black/60 to-transparent px-2 pb-1.5 pt-8">
                    {kicker && <span className="block text-[9px] font-semibold uppercase tracking-wider text-primary">{kicker}</span>}
                    <span className="block truncate text-[11px] font-semibold text-white">{perf ? r.person!.name : r.movie.title}</span>
                    {(perf || (s && engagement(s.likes, s.comments))) && (
                      <span className="block truncate text-[10px] text-white/65">{perf ? r.movie.title : engagement(s!.likes, s!.comments)}</span>
                    )}
                  </span>
                </Link>
                {isMe && <DeletePost kind="rating" id={r.id} compact className="absolute right-1 top-1 z-10" />}
                </div>
              );
            })}
          </div>
        ) : list.length === 0 && !(active === "posts" && grid.length) ? (
          <p className="text-sm text-muted-foreground">{isMe ? "Nothing here yet. Tap Log in the header to rate a movie you've seen." : "Nothing here yet."}</p>
        ) : (
          <ol className="space-y-2">
            {list.map((r, i) => (
              <li key={r.id} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2">
                {active === "ranked" || active === "actor" || active === "director" ? (
                  <span className="w-7 text-right text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                ) : (
                  <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">
                    {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                )}
                {(r.role === "movie" ? r.movie.poster_url : r.person?.profile_url) ? (
                  <Image
                    src={(r.role === "movie" ? r.movie.poster_url : r.person?.profile_url)!}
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
                  {social.get(r.id) && <RatingSocial ratingId={r.id} initial={social.get(r.id)!} signedIn={!!user} />}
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
      </section>
    </main>
  );
}

const GAME_LABEL: Record<ArcadePost["game"], string> = {
  clip: "Clip",
  edit: "Edit",
  recast: "Recast",
  quiz_daily: "Daily Quiz",
  goat_daily: "GOAT Draft",
  monthly_practice: "Arcade",
  list: "List",
  frames_daily: "Frame by Frame",
  grid_daily: "Movie Grid",
  hilo_daily: "Higher or Lower",
  box_office: "Box Office Call",
  oscar_ballot: "Oscar Ballot",
};

/** "3 likes · 1 comment", leaving out whatever is zero ("" when both are). */
function engagement(likes: number, comments: number): string {
  return [likes > 0 && `${likes} like${likes === 1 ? "" : "s"}`, comments > 0 && `${comments} comment${comments === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
}

/** A Lobby post in the profile's Posts grid: the clip or edit's frame (or its headline), with its label. */
function LobbyTile({ p, mine }: { p: ArcadePost; mine: boolean }) {
  const yt = (key: string | undefined) => (key && !key.startsWith("upload:") ? `https://i.ytimg.com/vi/${key}/hqdefault.jpg` : null);
  const first = p.edit?.segments[0];
  const listPoster = p.list?.rows.flatMap((r) => r.movies).find((m) => m.poster)?.poster ?? null;
  const img = p.clip ? yt(p.clip.video.key) : first ? (first.thumb ?? yt(first.key)) : listPoster;
  const title = p.clip?.movie_title ?? p.edit?.title ?? p.recast?.movie_title ?? p.list?.title ?? p.headline;
  const video = !!(p.clip || p.edit);
  return (
    <div data-post className="relative">
    <Link href={`/r/${p.id}`} className="group relative block overflow-hidden rounded-lg bg-muted ring-1 ring-white/8" title={p.caption ?? title}>
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={title} loading="lazy" className="aspect-[2/3] w-full object-cover transition group-hover:scale-105" />
      ) : (
        <div className="flex aspect-[2/3] items-center justify-center bg-linear-to-br from-primary/25 to-black p-3 text-center text-xs font-semibold text-white">{p.headline}</div>
      )}
      {video && (
        <span className="absolute left-1/2 top-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/30">
          ▶
        </span>
      )}
      <span className="absolute inset-x-0 top-0 bg-linear-to-b from-black/85 to-transparent px-2 pb-5 pt-1.5">
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-primary">{GAME_LABEL[p.game] ?? "Post"}</span>
        <span className="block truncate text-[11px] font-medium text-white">{title}</span>
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 to-transparent px-2 pb-1.5 pt-6 text-[11px] text-white/85">
        {engagement(p.social.likes, p.social.comments) || (p.caption ?? "")}
      </span>
    </Link>
    {mine && <DeletePost kind="post" id={p.id} compact className="absolute right-1 top-1 z-10" />}
    </div>
  );
}
