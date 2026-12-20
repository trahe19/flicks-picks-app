import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getFollowedTalent, getFollowFeed, type FollowFeedItem } from "@/services/talent-follows.service";

export const metadata: Metadata = { title: "Following · FlicksPicks" };

const monthKey = (d: string | null) => (d ? d.slice(0, 7) : "tba");
const monthLabel = (k: string) =>
  k === "tba" ? "Date not set yet" : new Date(`${k}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const dayLabel = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "TBA");

/** What's coming from the actors and directors you follow. */
export default async function FollowingPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const followed = user ? await getFollowedTalent(user.id) : [];
  const feed = await getFollowFeed(followed);

  const groups = new Map<string, FollowFeedItem[]>();
  for (const m of feed) {
    const k = monthKey(m.date);
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-3xl font-semibold">Following</h1>
        <p className="mt-1 text-muted-foreground">Upcoming movies from the actors and directors you follow, soonest first.</p>
      </header>

      {followed.length === 0 ? (
        <section className="rounded-2xl bg-card p-8 text-center ring-1 ring-white/8">
          <p className="text-lg font-medium">You&apos;re not following anyone yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Open any actor or director page and tap Follow. Their next movies land here.</p>
          <Link href="/talent" className="mt-4 inline-block rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            Browse actors & directors
          </Link>
        </section>
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-sm font-medium text-muted-foreground">{followed.length} following</h2>
            <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
              {followed.map((p) => (
                <Link key={p.tmdbId} href={`/talent/${p.tmdbId}`} className="group w-20 shrink-0 text-center">
                  <div className="mx-auto size-16 overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10 transition group-hover:ring-primary">
                    {p.profileUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.profileUrl} alt="" className="size-full object-cover" />
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs font-medium">{p.name}</p>
                </Link>
              ))}
            </div>
          </section>

          {feed.length === 0 ? (
            <p className="text-muted-foreground">Nothing announced yet from the people you follow. We&apos;ll show it here when there is.</p>
          ) : (
            [...groups.entries()].map(([k, items]) => (
              <section key={k} className="space-y-3">
                <h2 className="text-xl font-bold">{monthLabel(k)}</h2>
                <ul className="divide-y divide-white/8 rounded-2xl bg-card ring-1 ring-white/8">
                  {items.map((m) => (
                    <li key={m.tmdbId}>
                      <Link href={m.href} className="flex items-center gap-4 p-3 transition hover:bg-white/4">
                        <span className="w-14 shrink-0 text-center text-sm font-semibold tabular-nums text-primary">{dayLabel(m.date)}</span>
                        <div className="aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-md bg-white/5">
                          {m.posterUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.posterUrl} alt="" loading="lazy" className="size-full object-cover" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{m.title}</p>
                          <p className="truncate text-sm text-muted-foreground">
                            {m.people.map((p) => `${p.name} (${p.as})`).join(" · ")}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </main>
  );
}
