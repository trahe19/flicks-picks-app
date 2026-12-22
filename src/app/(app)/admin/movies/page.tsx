import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { currentSeasonYear, seasonWindow } from "@/utils/season";
import { RunUpdateButtons } from "./RunUpdateButtons";
import { BackfillYears } from "./BackfillYears";
import { catalogCounts } from "@/services/catalog.service";

export const metadata: Metadata = { title: "Admin — Movies" };
export const maxDuration = 300;

export default async function AdminMoviesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const profile = await getProfileById(user.id);
  if (!profile?.is_admin) redirect("/dashboard");

  const season = currentSeasonYear();
  const { from, to } = seasonWindow(season);
  const today = new Date().toISOString().slice(0, 10);
  const [{ count: seasonCount }, { count: upcomingCount }, { data: top }] = await Promise.all([
    supabase.from("movies").select("id", { count: "exact", head: true }).gte("release_date", from).lte("release_date", to),
    supabase.from("movies").select("id", { count: "exact", head: true }).gte("release_date", today).lte("release_date", to),
    supabase
      .from("movies")
      .select("id, title, release_date, popularity")
      .gte("release_date", today)
      .lte("release_date", to)
      .order("popularity", { ascending: false })
      .limit(15),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Movies and scores"
        description={`Season ${season} catalog: ${seasonCount ?? 0} movies (${upcomingCount ?? 0} still to release).`}
      />
      <p className="text-sm text-muted-foreground max-w-2xl">
        This runs automatically every night. Use these buttons to load the catalog right away or refresh live scores.
      </p>
      <RunUpdateButtons />
      <section className="space-y-2 rounded-xl border p-4">
        <h2 className="text-sm font-semibold">Past years (Movies browser)</h2>
        <p className="max-w-2xl text-xs text-muted-foreground">
          Loads English-language movies by year: up to 500 a year since 2000 (US theatrical), 300 for the 1970s–90s, 160 for 1930–69, 80 before that. Titles almost nobody saw are skipped. Each year takes a few seconds. Safe to re-run.
        </p>
        <BackfillYears counts={await catalogCounts()} />
      </section>
      {top && top.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold mb-2">Most anticipated upcoming releases</h2>
          <ul className="text-sm space-y-1">
            {top.map((m) => (
              <li key={m.id} className="flex justify-between max-w-md">
                <span>{m.title}</span>
                <span className="text-muted-foreground">{m.release_date}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
