import { Clapperboard, ListOrdered, Package, Scale, Trophy } from "lucide-react";
import { WeeklyPrompt } from "@/components/templates/WeeklyPrompt";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLobbyFeed, LOBBY_PAGE } from "@/services/lobby.service";
import { findPeople } from "@/services/ratings.service";
import { PostCard } from "@/components/lobby/PostCard";
import { PromoSlot } from "@/components/lobby/PromoSlot";
import { ArcadeCard } from "@/components/lobby/ArcadeCard";
import { FollowButton } from "@/components/ratings/FollowButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "The Lobby" };

/** The Lobby: what your friends are watching and saying, Instagram/Twitter style. */
export default async function LobbyPage({ searchParams }: { searchParams: Promise<{ tab?: string; before?: string; q?: string }> }) {
  const { tab, before, q } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/lobby");
  const mode = tab === "everyone" ? "everyone" : "following";
  const [posts, people] = await Promise.all([getLobbyFeed(user.id, mode, before), findPeople(user.id, q)]);
  const older = posts.length >= LOBBY_PAGE ? posts[posts.length - 1].at : null;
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
        {/* Post something: every template one tap away. */}
        <div className="flex items-center gap-2 overflow-x-auto rounded-2xl border bg-card/60 p-2 [scrollbar-width:none]">
          <span className="shrink-0 pl-1 text-xs font-semibold text-muted-foreground">Post a</span>
          {[
            { href: "/make?t=tier", label: "Tier list", icon: ListOrdered },
            { href: "/make?t=top10", label: "Top 10", icon: Trophy },
            { href: "/make?t=overunder", label: "Hot take", icon: Scale },
            { href: "/make?t=starter", label: "Starter pack", icon: Package },
            { href: "/studio", label: "Studio edit", icon: Clapperboard },
          ].map((x) => (
            <Link key={x.href} href={x.href} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold hover:border-primary/60 hover:text-primary">
              <x.icon className="size-4" /> {x.label}
            </Link>
          ))}
        </div>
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
                {p.kind === "arcade" ? <ArcadeCard post={p} signedIn viewerId={user.id} /> : <PostCard post={p} signedIn viewerId={user.id} />}
                {i % 6 === 5 && <PromoSlot index={Math.floor(i / 6) + 1} />}
              </Fragment>
            ))}
          </div>
        )}
        {older && (
          <Link
            href={`/lobby?${new URLSearchParams({ ...(mode === "everyone" ? { tab: "everyone" } : {}), before: older })}`}
            className="mx-auto block w-fit rounded-full border border-white/15 px-6 py-2.5 text-sm font-medium hover:border-primary/60"
          >
            Older posts
          </Link>
        )}
      </section>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:h-fit">
        <form className="flex gap-2" action="/lobby">
          {mode === "everyone" && <input type="hidden" name="tab" value="everyone" />}
          <input name="q" defaultValue={q} placeholder="Find people by name or @username" className="w-full rounded-full border bg-background px-4 py-2 text-sm" />
        </form>
        <div className="rounded-2xl bg-card p-3 ring-1 ring-white/8">
          <p className="px-1 pb-2 text-sm font-semibold">{q ? "Results" : "People to follow"}</p>
          {people.length === 0 ? (
            <p className="px-1 text-sm text-muted-foreground">{q ? "No one by that name." : "No suggestions yet."}</p>
          ) : (
            <ul className="space-y-1">
              {people.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 rounded-lg p-1.5">
                  <Avatar className="size-8">
                    <AvatarImage src={p.avatar_url ?? undefined} className="object-cover" />
                    <AvatarFallback className="text-[10px]">{p.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <Link href={`/u/${p.id}`} className="block truncate text-sm font-medium hover:underline">{p.username ? `@${p.username}` : p.display_name}</Link>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {p.username && p.display_name !== p.username ? `${p.display_name} · ` : ""}
                      {p.ratings} rating{p.ratings === 1 ? "" : "s"}
                    </p>
                  </div>
                  <FollowButton userId={p.id} following={p.viewerFollows} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <PromoSlot />
      </aside>
    </div>
  );
}
