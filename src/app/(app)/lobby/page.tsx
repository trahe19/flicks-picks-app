import { FilmOfTheDay } from "@/components/daily/FilmOfTheDay";
import { PostBar } from "@/components/templates/PostBar";
import { WeeklyPrompt } from "@/components/templates/WeeklyPrompt";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getAllTimeLookup } from "@/services/all-time.service";
import { createClient } from "@/lib/supabase/server";
import { getLobbyFeed, LOBBY_PAGE } from "@/services/lobby.service";
import { applyHides, getFeedHides, getTopLobbyFeed, isLongRead } from "@/services/feed-rank.service";
import { LessLikeThis } from "@/components/lobby/LessLikeThis";
import { track } from "@/services/events.service";
import { variantFor } from "@/utils/experiments";
import { findPeople } from "@/services/ratings.service";
import { PostCard } from "@/components/lobby/PostCard";
import { PromoSlot } from "@/components/lobby/PromoSlot";
import { isPremium } from "@/services/premium.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { ArcadeCard } from "@/components/lobby/ArcadeCard";
import { FollowButton } from "@/components/ratings/FollowButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "The Lobby" };

/** The Lobby: what your friends are watching and saying, Instagram/Twitter style. */
export default async function LobbyPage({ searchParams }: { searchParams: Promise<{ tab?: string; before?: string; q?: string; sort?: string; page?: string }> }) {
  const { tab, before, q, sort: sortParam, page: pageParam } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/lobby");
  const mode = tab === "everyone" ? "everyone" : "following";
  // The Arcade cards' poster table takes several seconds to build, longer than the cards wait for
  // it, so it's finished (and saved) after the page is sent rather than cut off with the request.
  after(() => getAllTimeLookup().then(() => undefined, () => undefined));
  // Everyone tab: "Top" (quality-ranked) or "Newest". Default depends on the lobby_rank A/B test.
  const variant = variantFor(user.id, "lobby_rank");
  const sort = mode === "everyone" ? (sortParam === "top" || sortParam === "newest" ? sortParam : variant) : "newest";
  const page = Math.max(0, Math.min(20, Number(pageParam) || 0));
  const [feed, people, hides, premium, inGuild] = await Promise.all([
    sort === "top" ? getTopLobbyFeed(user.id, page) : getLobbyFeed(user.id, mode, before),
    findPeople(user.id, q),
    getFeedHides(user.id),
    isPremium(user.id),
    createAdminClient().from("guild_critics").select("guild_id", { count: "exact", head: true }).eq("critic_id", user.id).then((r) => (r.count ?? 0) > 0),
  ]);
  const posts = sort === "top" ? feed : applyHides(feed, hides);
  after(() => track(user.id, "lobby_view", { path: "/lobby", variant: `lobby_rank:${variant}`, props: { tab: mode, sort, page } }));
  // Suggestions are people you don't follow yet (search them all from the header search).
  const suggestions = q ? people : people.filter((p) => !p.viewerFollows);
  const older = sort !== "top" && feed.length >= LOBBY_PAGE ? feed[feed.length - 1].at : null;
  const nextTopPage = sort === "top" && feed.length >= LOBBY_PAGE ? page + 1 : null;
  const tabHref = (t: string) => (t === "following" ? "/lobby" : `/lobby?tab=${t}`);

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,36rem)_300px] lg:justify-center">
      <section className="min-w-0 space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold">The Lobby</h1>
            <p className="text-sm text-muted-foreground">What everyone&apos;s watching, rating and arguing about.</p>
          </div>
        </header>
        <FilmOfTheDay userId={user.id} compact />
        <PostBar />
        <WeeklyPrompt compact />
        <nav className="flex border-b">
          {[
            { key: "following", label: "Following" },
            { key: "everyone", label: "Everyone" },
          ].map((t) => (
            <Link
              key={t.key}
              href={tabHref(t.key)}
              aria-current={mode === t.key ? "page" : undefined}
              className={cn("-mb-px flex-1 border-b-2 py-2.5 text-center text-sm font-medium", mode === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {mode === "everyone" && (
          <div className="flex items-center gap-1 text-sm">
            {(["top", "newest"] as const).map((sv) => (
              <Link
                key={sv}
                href={`/lobby?tab=everyone&sort=${sv}`}
                aria-current={sort === sv ? "page" : undefined}
                className={cn("rounded-full px-3 py-1", sort === sv ? "bg-white/10 font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {sv === "top" ? "Top" : "Newest"}
              </Link>
            ))}
          </div>
        )}

        {posts.length === 0 ? (
          <div className="rounded-2xl bg-card p-8 text-center ring-1 ring-white/8">
            <p className="font-medium">{mode === "following" ? "Nothing here yet." : "No posts yet."}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "following" ? "Rate a movie or follow a few people and their posts show up here." : "Be the first: log a movie you've seen."}
            </p>
            {mode === "following" && (
              <Link href="/lobby?tab=everyone" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">See what everyone&apos;s posting</Link>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {posts.map((p, i) => (
              <Fragment key={p.id}>
                <div>
                  {p.user.id !== user.id && <LessLikeThis authorId={p.user.id} authorName={p.user.name} kind={p.kind === "arcade" ? p.game : "rating"} />}
                  {p.kind === "arcade" ? <ArcadeCard post={p} signedIn viewerId={user.id} /> : <PostCard post={p} signedIn viewerId={user.id} longRead={isLongRead(p)} />}
                </div>
                {i % 6 === 5 && <PromoSlot index={Math.floor(i / 6) + 1} premium={premium} inGuild={inGuild} />}
              </Fragment>
            ))}
          </div>
        )}
        {nextTopPage !== null && (
          <Link href={`/lobby?tab=everyone&sort=top&page=${nextTopPage}`} className="mx-auto block w-fit rounded-full border border-white/15 px-6 py-2.5 text-sm font-medium hover:border-primary/60">
            More posts
          </Link>
        )}
        {older && (
          <Link
            href={`/lobby?${new URLSearchParams({ ...(mode === "everyone" ? { tab: "everyone", sort: "newest" } : {}), before: older })}`}
            className="mx-auto block w-fit rounded-full border border-white/15 px-6 py-2.5 text-sm font-medium hover:border-primary/60"
          >
            Older posts
          </Link>
        )}
      </section>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:h-fit">
        <div>
          <p className="px-1 pb-2 text-sm font-semibold">{q ? "Results" : "People to follow"}</p>
          {suggestions.length === 0 ? (
            <p className="px-1 text-sm text-muted-foreground">{q ? "No one by that name." : "You follow everyone we'd suggest. Find more from the search up top."}</p>
          ) : (
            <ul className="space-y-1">
              {suggestions.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 rounded-lg p-1.5">
                  <Avatar className="size-8">
                    <AvatarImage src={p.avatar_url ?? undefined} className="object-cover" />
                    <AvatarFallback className="text-[10px]">{p.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <Link href={`/u/${p.id}`} className="block truncate text-sm font-medium hover:underline">{p.username ? `@${p.username}` : p.display_name}</Link>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {p.mutuals?.length
                        ? `Followed by ${p.mutuals.slice(0, 2).join(" and ")}${p.mutuals.length > 2 ? ` +${p.mutuals.length - 2}` : ""}`
                        : `${p.username && p.display_name !== p.username ? `${p.display_name} · ` : ""}${p.ratings} rating${p.ratings === 1 ? "" : "s"}`}
                    </p>
                  </div>
                  <FollowButton userId={p.id} following={p.viewerFollows} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <PromoSlot premium={premium} inGuild={inGuild} />
      </aside>
    </div>
  );
}
