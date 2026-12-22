import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getGuildById } from "@/services/guild.service";
import { isPremium } from "@/services/premium.service";
import { projectMovies, projectTalent } from "@/services/projections.service";
import { gradeDraft, type GradedPick } from "@/utils/draft-grades";
import { releaseMonth } from "@/utils/lineup";
import { seasonMonths } from "@/utils/season";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Draft grades" };

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function DraftGradesPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const admin = createAdminClient();
  const { data: draft } = await admin
    .from("drafts")
    .select("id, status")
    .eq("guild_id", guildId)
    .eq("season_year", guild.season_year)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!draft || draft.status !== "completed") redirect(`/guilds/${guildId}/draft`);

  const [{ data: picks }, { data: members }, premium] = await Promise.all([
    admin
      .from("draft_picks")
      .select("round, pick_number, critic_id, movie_id, person_id, talent_role, movies(title, release_date, fantasy_points), people(name)")
      .eq("draft_id", draft.id)
      .order("pick_number"),
    admin.from("guild_critics").select("critic_id, profiles(display_name)").eq("guild_id", guildId),
    isPremium(user.id),
  ]);
  type P = {
    round: number;
    pick_number: number;
    critic_id: string;
    movie_id: string | null;
    person_id: string | null;
    talent_role: "actor" | "director" | null;
    movies: { title: string; release_date: string | null; fantasy_points: number | null } | null;
    people: { name: string } | null;
  };
  const list = (picks ?? []) as unknown as P[];
  // A movie that's out is graded on what it really scored; the rest on projections from buzz.
  const today = new Date().toISOString().slice(0, 10);
  const realScore = (p: P) =>
    p.movie_id && p.movies?.fantasy_points != null && p.movies.release_date && p.movies.release_date <= today ? Number(p.movies.fantasy_points) : null;
  const anyReal = list.some((p) => realScore(p) !== null);
  const [mp, tp] = await Promise.all([
    projectMovies(list.filter((p) => p.movie_id).map((p) => p.movie_id!)),
    projectTalent(
      list.filter((p) => p.person_id).map((p) => ({ person_id: p.person_id!, role: p.talent_role! })),
      `${guild.season_year}-01-01`,
      `${guild.season_year}-12-31`
    ),
  ]);
  const name = (id: string) =>
    ((members ?? []) as unknown as Array<{ critic_id: string; profiles: { display_name: string } | null }>).find((m) => m.critic_id === id)?.profiles?.display_name ?? "Critic";
  const critics = [...new Set(list.map((p) => p.critic_id))];
  const teams = critics.map((c) => ({
    critic_id: c,
    picks: list
      .filter((p) => p.critic_id === c)
      .map(
        (p): GradedPick => ({
          round: p.round,
          pick: p.pick_number,
          key: p.movie_id ? `movie:${p.movie_id}` : `${p.talent_role}:${p.person_id}`,
          title: p.movie_id ? p.movies?.title ?? "Movie" : `${p.people?.name ?? "Talent"} (${p.talent_role})`,
          proj: p.movie_id ? realScore(p) ?? mp.get(p.movie_id) ?? 0 : tp.get(`${p.talent_role}:${p.person_id}`) ?? 0,
          month: p.movie_id ? releaseMonth(p.movies?.release_date ?? null, guild.season_year) : null,
        })
      ),
  }));
  const grades = gradeDraft(teams, seasonMonths().map((m) => m.month)).sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-6">
      <Link href={`/guilds/${guildId}/draft`} className="text-sm text-muted-foreground hover:text-foreground">
        ← Draft results
      </Link>
      <PageHeader
        title="Draft grades"
        description={
          anyReal
            ? "Every team graded against the rest of the guild: movies that are out count what they really scored, the rest count their projections."
            : "Every team graded on projected points from its picks, against the rest of the guild. Grades update with real scores as movies come out."
        }
      />
      <div className="grid gap-3 md:grid-cols-2">
        {grades.map((g) => (
          <section key={g.critic_id} className={cn("rounded-xl border p-4", g.critic_id === user.id && "ring-1 ring-primary/50")}>
            <div className="flex items-center justify-between">
              <p className="font-semibold">{g.critic_id === user.id ? "You" : name(g.critic_id)}</p>
              <span className={cn("text-3xl font-black", g.grade.startsWith("A") ? "text-emerald-400" : g.grade.startsWith("B") ? "text-primary" : "text-rose-300")}>{g.grade}</span>
            </div>
            <p className="text-xs text-muted-foreground">{g.total.toFixed(1)} {anyReal ? "points (real where released)" : "projected points"}</p>
            {premium ? (
              <ul className="mt-2 space-y-1 text-sm">
                {g.bestValue && (
                  <li>
                    <span className="text-emerald-400">Best value:</span> {g.bestValue.title} (round {g.bestValue.round}, {g.bestValue.proj.toFixed(1)} pts)
                  </li>
                )}
                {g.biggestReach && (
                  <li>
                    <span className="text-rose-300">Biggest reach:</span> {g.biggestReach.title} (round {g.biggestReach.round}, {g.biggestReach.proj.toFixed(1)} pts)
                  </li>
                )}
                <li className="text-muted-foreground">
                  {g.emptyMonths.length ? `No movie in ${g.emptyMonths.map((m) => MONTHS[m]).join(", ")}. Fill it from the Vault.` : "A movie in every month."}
                </li>
              </ul>
            ) : (
              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="size-3 text-amber-400" /> Best value, biggest reach and month holes with{" "}
                <Link href="/premium" className="text-amber-400 hover:underline">
                  Premium
                </Link>
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
