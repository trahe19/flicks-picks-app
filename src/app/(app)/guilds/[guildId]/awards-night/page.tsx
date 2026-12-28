import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getGuildById } from "@/services/guild.service";
import { getPlayoffs } from "@/services/playoff.service";
import { getMessages } from "@/services/chat.service";
import { getProfileById } from "@/services/auth.service";
import { AWARD_CATEGORIES } from "@/utils/playoffs";
import { GuildChat, LiveRefresh } from "@/components/guild/AwardsNightLive";
import { setAwardWonAction } from "@/app/(app)/admin/awards/actions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Awards night" };
export const dynamic = "force-dynamic";

/** Oscar Night, live: the Flicks Cup final (and the Razzie), every category as winners come in, and league chat. */
export default async function AwardsNightPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const admin = createAdminClient();
  const [view, messages, profile, { data: results }] = await Promise.all([
    getPlayoffs(guildId),
    getMessages(guildId, user.id).catch(() => []),
    getProfileById(user.id),
    admin.from("award_results").select("id, category, won, movie_id, person_id, movies(title), people(name)").eq("season_year", guild.season_year).eq("show", "oscars"),
  ]);
  const isAdmin = !!profile?.is_admin;
  const tonight = view.matchups.filter((m) => m.round === "final" || m.round === "razzie");
  type R = { id: string; category: string; won: boolean; movies: { title: string } | null; people: { name: string } | null };
  const rows = (results ?? []) as unknown as R[];
  const categories = AWARD_CATEGORIES.filter((c) => c.show === "oscars" && rows.some((r) => r.category === c.name));
  const announced = categories.filter((c) => rows.some((r) => r.category === c.name && r.won)).length;

  return (
    <div className="space-y-6">
      <LiveRefresh />
      <Link href={`/guilds/${guildId}/playoffs`} className="text-sm text-muted-foreground hover:text-foreground">
        ← Playoffs
      </Link>
      <PageHeader title="Oscar Night, live" description={`Scores update as winners are entered. ${announced} of ${categories.length} categories announced.`} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {tonight.length === 0 && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Oscar Night matchups appear once the bracket is set.</p>}
          {tonight.map((m) => (
            <section key={m.id} className="rounded-xl border p-4">
              <h3 className="mb-3 font-semibold">{m.round === "final" ? "The Flicks Cup final" : "The Razzie"}</h3>
              <ol className="space-y-2">
                {[...m.sides].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map((s, i) => (
                  <li key={s.critic_id} className={cn("flex items-center gap-3 rounded-lg p-2", i === 0 ? "bg-primary/10" : "bg-muted/30")}>
                    <span className="w-6 text-center font-bold">{i + 1}</span>
                    <span className="flex-1 font-medium">
                      <span className="text-xs text-muted-foreground">#{s.seed}</span> {s.name}
                      <span className="block truncate text-xs font-normal text-muted-foreground">{s.lines.slice(0, 3).map((l) => l.title).join(" · ") || "Nothing yet"}</span>
                    </span>
                    <span className="text-2xl font-black tabular-nums">{(s.score ?? 0).toFixed(0)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <section className="rounded-xl border p-4">
            <h3 className="mb-3 font-semibold">Categories</h3>
            {categories.length === 0 && <p className="text-sm text-muted-foreground">Nominees show up here once they&apos;re entered.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {categories.map((c) => (
                <div key={c.name} className="rounded-lg bg-muted/20 p-2">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.name}</p>
                  <ul className="space-y-0.5 text-sm">
                    {rows
                      .filter((r) => r.category === c.name)
                      .map((r) => (
                        <li key={r.id} className={cn("flex items-center justify-between gap-2", r.won && "font-semibold text-primary")}>
                          <span className="truncate">
                            {r.won && "Winner · "}
                            {r.people?.name ? `${r.people.name} (${r.movies?.title ?? ""})` : r.movies?.title}
                          </span>
                          {isAdmin && (
                            <form action={setAwardWonAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="won" value={String(!r.won)} />
                              <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" type="submit">
                                {r.won ? "Undo" : "Winner"}
                              </Button>
                            </form>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
        <GuildChat guildId={guildId} me={user.id} initial={messages} />
      </div>
    </div>
  );
}
