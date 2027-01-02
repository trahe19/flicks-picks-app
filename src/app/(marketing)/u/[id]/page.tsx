import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Mascot } from "@/components/brand/Logo";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { Clapperboard, Crown, Film, Gamepad2, Grid3x3, Heart, LayoutList, ListOrdered, Lock, MessageCircle, Music2, Play, Trophy } from "lucide-react";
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
import { MessageButton } from "@/components/dm/MessageButton";
import { ShareButton } from "@/components/social/ShareButton";
import { RatingSocial } from "@/components/ratings/RatingSocial";
import { canSeeRatings, getRatingSocial } from "@/services/social.service";
import { ScoreBadge } from "@/components/ratings/ScoreBadge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; show?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (id === "me") return { title: "Your profile" };
  const p = await getPublicProfile(id, null);
  if (!p) return { title: "Profile" };
  // What a shared link shows in a text thread: their name, bio and photo.
  const description = p.bio || `${p.username ? `@${p.username}` : p.display_name}'s ratings, lists and edits on FlicksPicks.`;
  return {
    title: `${p.display_name} on FlicksPicks`,
    description,
    openGraph: { title: `${p.display_name} on FlicksPicks`, description, ...(p.avatar_url ? { images: [{ url: p.avatar_url }] } : {}) },
    twitter: { card: "summary", title: `${p.display_name} on FlicksPicks`, description },
  };
}

const TABS = [
  { key: "posts", label: "Posts", icon: Grid3x3 },
  { key: "ranked", label: "Ranked", icon: ListOrdered },
  { key: "lists", label: "Lists", icon: LayoutList },
  { key: "watched", label: "Watched", icon: Film },
  { key: "watchlist", label: "Watchlist", icon: Clapperboard },
  { key: "actor", label: "Actors", icon: null },
  { key: "director", label: "Directors", icon: null },
  { key: "arcade", label: "Arcade", icon: Gamepad2 },
  { key: "trophies", label: "Trophies", icon: Trophy },
] as const;

/** The Posts grid's filter chips: everything, or one kind of post. */
type PostKind = "rating" | "edit" | "list" | "recast" | "arcade";
const KINDS: Array<{ key: PostKind; label: string }> = [
  { key: "rating", label: "Ratings" },
  { key: "edit", label: "Edits & clips" },
  { key: "list", label: "Lists" },
  { key: "recast", label: "Recasts" },
  { key: "arcade", label: "Arcade" },
];
// Clips and Studio edits share one filter.
const kindOf = (g: ArcadePost["game"]): PostKind => (g === "edit" || g === "clip" ? "edit" : g === "list" || g === "recast" ? g : "arcade");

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
  const { tab: rawTab = "posts", show: rawShow } = await searchParams;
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

  const count = (n: number, one: string, many: string) => (
    <>
      <span className="num block text-3xl text-foreground">{n}</span>
      <span className="eyebrow text-[11px] text-muted-foreground">{n === 1 ? one : many}</span>
    </>
  );
  const shareCls = "flex items-center justify-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/15";
  // Filled in once the posts are loaded (a private profile shows only the follow counts).
  const headerWith = (posts: number | null, soundtrack?: { href: string; label: string } | null) => (
    <header className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-center gap-5 sm:gap-8">
        <Avatar className="size-20 shrink-0 ring-2 ring-primary/40 ring-offset-2 ring-offset-background sm:size-28">
          <AvatarImage src={profile.avatar_url ?? undefined} className="object-cover" />
          <AvatarFallback className="text-2xl">{initials}</AvatarFallback>
        </Avatar>
        <div className="grid flex-1 grid-cols-3 text-center sm:max-w-xs">
          <div>{posts === null ? count(0, "post", "posts") : count(posts, "post", "posts")}</div>
          <Link href={`/u/${id}/followers`} className="hover:opacity-80">{count(profile.followers, "follower", "followers")}</Link>
          <Link href={`/u/${id}/following`} className="hover:opacity-80">{count(profile.following, "following", "following")}</Link>
        </div>
      </div>
      <div className="min-w-0">
        {/* Your username is the headline; your name sits under it. */}
        <h1 className="text-lg font-semibold leading-tight [overflow-wrap:anywhere] sm:text-xl">{profile.username ? `@${profile.username}` : profile.display_name}</h1>
        {profile.username && profile.display_name && profile.display_name !== profile.username && (
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{profile.display_name}</p>
        )}
        {(profile.isCofounder || profile.isPremium || cert.certified) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {cert.certified && <CertifiedBadge />}
            {profile.isCofounder && <CofounderBadge />}
            {profile.isPremium && <PremiumBadge />}
          </div>
        )}
        {profile.bio && <p className="mt-1.5 whitespace-pre-line text-sm">{profile.bio}</p>}
        {soundtrack && (
          <Link href={soundtrack.href} className="mt-1 inline-flex max-w-full items-center gap-1.5 text-xs text-primary hover:underline">
            <Music2 className="size-3.5 shrink-0" /> <span className="truncate">{soundtrack.label}</span>
          </Link>
        )}
      </div>
      {isMe ? (
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:max-w-md">
          <Link href="/profile" className="rounded-lg bg-white/10 px-3 py-1.5 text-center text-sm font-semibold hover:bg-white/15">
            Edit profile
          </Link>
          <InviteFriendsButton userId={id} className="w-full" />
          <ShareButton path={`/u/${id}`} text="My movie ratings on FlicksPicks" label="Share profile" iconOnly className={shareCls} />
        </div>
      ) : (
        <div className={user ? "grid grid-cols-[1fr_1fr_auto] gap-2 sm:max-w-md" : "grid grid-cols-[1fr_auto] gap-2 sm:max-w-sm"}>
          {user ? <div className="[&>*]:w-full"><FollowButton userId={id} following={profile.viewerFollows} /></div> : <span />}
          {user && <MessageButton userId={id} />}
          <ShareButton path={`/u/${id}`} text={`${profile.display_name} on FlicksPicks`} label="Share profile" iconOnly className={shareCls} />
        </div>
      )}
    </header>
  );
  const header = headerWith(null);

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
  const templatePosts = active === "lists" ? lobbyAll.filter((p) => p.game === "list") : [];
  // Every post they've made (ratings plus what they shared to the Lobby), newest first; the chips
  // above the grid narrow it to one kind.
  const allPosts: Array<{ at: string; kind: PostKind; rating?: UserRating; post?: ArcadePost }> = [
    ...all.filter((r) => r.in_feed !== false).map((r) => ({ at: r.created_at, kind: "rating" as const, rating: r })),
    ...lobbyAll.map((p) => ({ at: p.at, kind: kindOf(p.game), post: p })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const postCount = allPosts.length;
  const hasArcade =
    arcade.monthly.accuracy !== null || arcade.goat.accuracy !== null || arcade.quiz.accuracy !== null || (arcade.boxOffice.accuracy !== null && !!arcade.boxOffice.scored) || arcade.frames.played + arcade.grid.played + arcade.hilo.played > 0;
  const show = KINDS.some((k) => k.key === rawShow) ? (rawShow as PostKind) : null;
  const kindCounts = KINDS.map((k) => ({ ...k, n: allPosts.filter((x) => x.kind === k.key).length })).filter((k) => k.n > 0);
  const grid = active === "posts" ? allPosts.filter((x) => !show || x.kind === show) : [];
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
    <main className="mx-auto max-w-4xl space-y-6 px-4 pb-16 pt-6">
      {themeTracks.length > 0 && <ThemeMusic autoplay={viewerMusic.autoplay} tracks={themeTracks} />}
      {headerWith(postCount, themeLink ? { href: themeLink.href, label: `Soundtrack: ${themeLink.label}` } : null)}
      {isMe && !profile.isPublic && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><Lock className="size-3.5" /> Your profile is friends only: just people you follow back can see your ratings. Change it in Edit profile.</p>
      )}

      {isMe && <CertifiedChecklist cert={cert} />}

      {/* Top four: one row under the bio, No. 1 in gold. */}
      {(topFour.some(Boolean) || isMe) && (
        <section className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <h2 className="eyebrow text-muted-foreground">Top four</h2>
            {isMe && <Link href="/profile#top-four" className="text-xs text-primary hover:underline">Pick yours</Link>}
          </div>
          <div className="mx-auto w-full max-w-sm space-y-3">
            {/* No. 1, crowned */}
            <div className="mx-auto w-32 sm:w-36">
              <div className="relative">
                <Crown className="absolute -top-4 left-1/2 z-10 size-7 -translate-x-1/2 fill-amber-300 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]" />
                <div className="rounded-xl bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 p-[3px] shadow-[0_0_30px_rgba(251,191,36,0.3)]">
                  <Poster m={topFour[0]} className="rounded-[9px] ring-0" />
                </div>
              </div>
              {topFour[0] && <p className="mt-1.5 truncate text-center text-xs font-semibold">{topFour[0].title}</p>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {topFour.slice(1, 4).map((m, i) => (
                <div key={i} className="relative">
                  <span className="absolute left-1 top-1 z-10 rounded-full bg-black/75 px-1.5 text-[10px] font-bold text-white">{i + 2}</span>
                  <Poster m={m} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Ratings, diary, watchlist */}
      <section className="space-y-3">
        <nav className="-mx-4 flex overflow-x-auto border-t px-4 sm:mx-0 sm:justify-center sm:px-0">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/u/${id}?tab=${t.key}`}
              aria-current={active === t.key ? "page" : undefined}
              className={cn(
                "-mt-px flex shrink-0 items-center gap-1.5 border-t-2 px-3 py-2.5 text-xs font-semibold uppercase tracking-wider",
                active === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.icon && <t.icon className="size-3.5" />} {t.label}
            </Link>
          ))}
        </nav>
        {active !== "posts" && active !== "trophies" && active !== "arcade" && (
          <p className="text-center text-xs text-muted-foreground">{thisYear.length} rated this year · {watched.length} watched · {watchlist.length} on watchlist</p>
        )}

        {isMe && (active === "posts" || active === "lists") && <PostBar />}

        {active === "posts" && kindCounts.length > 1 && (
          <div className="fp-pills">
            {[{ key: null as PostKind | null, label: "All", n: allPosts.length }, ...kindCounts].map((k) => (
              <Link
                key={k.key ?? "all"}
                href={`/u/${id}${k.key ? `?show=${k.key}` : ""}`}
                scroll={false}
                aria-current={show === k.key ? "page" : undefined}
                className="fp-pill py-1"
              >
                {k.label} <span className="tabular-nums opacity-60">{k.n}</span>
              </Link>
            ))}
          </div>
        )}

        {active === "trophies" ? (
          <div className="space-y-8 pt-2">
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

          </div>
        ) : active === "arcade" ? (
          <div className="space-y-4 pt-2">
      {!hasArcade && <p className="text-sm text-muted-foreground">{isMe ? "Play a daily game in the Arcade and your stats show up here." : "No Arcade games played yet."}</p>}
      {hasArcade && (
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
              value={arcade.boxOffice.accuracy !== null && arcade.boxOffice.scored ? `${Math.round(arcade.boxOffice.accuracy)}%` : "—"}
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

            <Link href="/arcade" className="inline-block text-sm font-medium text-primary hover:underline">Go to the Arcade</Link>
          </div>
        ) : active === "lists" ? (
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {grid.map(({ rating, post }) => {
              if (post) return <LobbyTile key={post.id} p={post} mine={isMe} />;
              const r = rating!;
              const s = social.get(r.id);
              // The still picked for the post fills the tile; otherwise a performance shows the
              // person and a movie its poster.
              const perf = r.role !== "movie" && r.role !== "soundtrack" && r.person;
              const img = r.still_url ?? (perf ? (r.person!.profile_url ?? r.movie.poster_url) : r.movie.poster_url);
              const label = perf ? `${r.person!.name} in ${r.movie.title}` : r.role === "soundtrack" ? `Soundtrack of ${r.movie.title}` : r.movie.title;
              return (
                <div key={r.id} data-post className="relative">
                <Link href={`/r/${r.id}`} className="group relative block overflow-hidden rounded-xl bg-muted ring-1 ring-white/10 transition hover:ring-primary/50" title={label}>
                  {img ? (
                    <Image src={img} alt={label} width={240} height={320} className={cn("aspect-[4/5] w-full object-cover", r.still_url && "object-[center_35%]")} unoptimized />
                  ) : (
                    <div className="flex aspect-[4/5] items-center justify-center p-2 text-center text-xs">{label}</div>
                  )}
                  <span className="absolute left-1 top-1 rounded bg-black/65 px-1.5 py-0.5 backdrop-blur-sm">
                    <span className={cn("text-xs font-black tabular-nums", scoreTone(r.score))}>{formatScore(r.score)}</span>
                  </span>
                  {perf && <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/80 to-transparent px-1.5 pb-1 pt-5 text-[10px] font-semibold text-white">{r.person!.name}</span>}
                  <TileHover likes={s?.likes ?? 0} comments={s?.comments ?? 0} />
                </Link>
                {isMe && <DeletePost kind="rating" id={r.id} compact className="absolute right-2 top-2 z-10" />}
                </div>
              );
            })}
          </div>
        ) : list.length === 0 && !(active === "posts" && grid.length) ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <Mascot width={180} />
            <p className="text-sm text-muted-foreground">{isMe ? "Nothing here yet. Tap Log in the header to rate a movie you've seen." : "Nothing here yet."}</p>
          </div>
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
  oscar_ballot: "Awards Ballot",
};

/** Instagram-style: likes and comments over the tile on hover. */
function TileHover({ likes, comments }: { likes: number; comments: number }) {
  return (
    <span className="pointer-events-none absolute inset-0 hidden items-center justify-center gap-4 bg-black/45 text-sm font-semibold text-white opacity-0 transition group-hover:opacity-100 sm:flex">
      <span className="flex items-center gap-1"><Heart className="size-4 fill-white" /> {likes}</span>
      <span className="flex items-center gap-1"><MessageCircle className="size-4 fill-white" /> {comments}</span>
    </span>
  );
}

/** A Lobby post in the profile's Posts grid: the clip or edit's frame (or its headline), with a small kind icon. */
function LobbyTile({ p, mine }: { p: ArcadePost; mine: boolean }) {
  const yt = (key: string | undefined) => (key && !key.startsWith("upload:") ? `https://i.ytimg.com/vi/${key}/hqdefault.jpg` : null);
  const first = p.edit?.segments[0];
  const listPoster = p.list?.rows.flatMap((r) => r.movies).find((m) => m.poster)?.poster ?? null;
  const img = p.clip ? yt(p.clip.video.key) : first ? (first.thumb ?? yt(first.key)) : listPoster;
  const title = p.clip?.movie_title ?? p.edit?.title ?? p.recast?.movie_title ?? p.list?.title ?? p.headline;
  const kind = kindOf(p.game);
  const Icon = kind === "edit" ? Play : kind === "list" ? LayoutList : kind === "arcade" ? Gamepad2 : null;
  return (
    <div data-post className="relative">
    <Link href={`/r/${p.id}`} className="group relative block overflow-hidden rounded-xl bg-muted ring-1 ring-white/10 transition hover:ring-primary/50" title={p.caption ?? title}>
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={title} loading="lazy" className="aspect-[4/5] w-full object-cover" />
      ) : (
        <div className="flex aspect-[4/5] flex-col items-center justify-center gap-1 bg-linear-to-br from-primary/25 to-black p-3 text-center">
          <span className="eyebrow text-primary">{GAME_LABEL[p.game] ?? "Post"}</span>
          <span className="line-clamp-4 text-xs font-semibold text-white">{p.headline}</span>
        </div>
      )}
      {Icon && (
        <span className="absolute bottom-2 right-2 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          <Icon className={cn("size-4", Icon === Play && "fill-white")} />
        </span>
      )}
      {img && kind === "list" && <span className="absolute inset-x-0 top-0 truncate bg-linear-to-b from-black/80 to-transparent px-1.5 pb-4 pt-1 text-[10px] font-semibold text-white">{title}</span>}
      <TileHover likes={p.social.likes} comments={p.social.comments} />
    </Link>
    {mine && <DeletePost kind="post" id={p.id} compact className="absolute right-2 top-2 z-10" />}
    </div>
  );
}
