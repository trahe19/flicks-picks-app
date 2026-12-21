import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { findPeople, getFeed } from "@/services/ratings.service";
import { FollowButton } from "@/components/ratings/FollowButton";
import { RatingFeed } from "@/components/ratings/RatingFeed";
import { PageHeader } from "@/components/layout/PageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export const metadata: Metadata = { title: "Friends" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [people, feed] = await Promise.all([findPeople(user.id, q), getFeed(user.id, 30)]);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <section className="min-w-0 space-y-4">
        <PageHeader title="Friends" description="Follow people to see what they're rating." actions={<Link href={`/u/${user.id}`} className="text-sm font-medium text-primary hover:underline">My ratings</Link>} />
        <h2 className="font-semibold">Latest from people you follow</h2>
        {feed.length ? (
          <RatingFeed items={feed} />
        ) : (
          <p className="text-sm text-muted-foreground">Follow a few people and their ratings show up here.</p>
        )}
      </section>
      <aside className="space-y-3">
        <form className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="Find people by name" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
        </form>
        <h2 className="text-sm font-semibold">{q ? "Results" : "Suggested: your guildmates and active raters"}</h2>
        {people.length === 0 ? (
          <p className="text-sm text-muted-foreground">{q ? "No one by that name." : "No suggestions yet."}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 p-3">
                <Avatar className="size-9">
                  <AvatarImage src={p.avatar_url ?? undefined} />
                  <AvatarFallback className="text-xs">{p.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <Link href={`/u/${p.id}`} className="block truncate text-sm font-medium hover:underline">{p.display_name}</Link>
                  <p className="text-xs text-muted-foreground">{p.ratings} rating{p.ratings === 1 ? "" : "s"}</p>
                </div>
                <FollowButton userId={p.id} following={p.viewerFollows} />
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
