import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfileById } from "@/services/auth.service";
import { seasonWindow } from "@/utils/season";
import { saveAwardsAction } from "./actions";

export const metadata: Metadata = { title: "Admin — Awards" };

interface Props {
  searchParams: Promise<{ season?: string }>;
}

export default async function AdminAwardsPage({ searchParams }: Props) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await getProfileById(user.id))?.is_admin) redirect("/dashboard");

  const now = new Date();
  const defaultSeason = now.getUTCMonth() + 1 <= 3 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
  const season = Number((await searchParams).season) || defaultSeason;
  const { from, to } = seasonWindow(season);
  const admin = createAdminClient();

  // Movies on any roster this season, plus any with awards on file.
  const { data: rostered } = await admin
    .from("roster_movies")
    .select("movie_id, rosters!inner(season_year), movies!inner(id, title, release_date)")
    .eq("rosters.season_year", season);
  type R = { movies: { id: string; title: string; release_date: string | null } };
  const movies = new Map(((rostered ?? []) as unknown as R[]).map((r) => [r.movies.id, r.movies]));
  const { data: awardRows } = await admin.from("movie_awards").select("*, movies!inner(id, title, release_date)").gte("movies.release_date", from).lte("movies.release_date", to);
  type A = { movie_id: string; globe_wins: number; oscar_nominations: number; oscar_wins: number; best_picture_win: boolean; manual: boolean; movies: R["movies"] };
  const awards = new Map(((awardRows ?? []) as unknown as A[]).map((a) => [a.movie_id, a]));
  for (const a of awards.values()) movies.set(a.movies.id, a.movies);
  const list = [...movies.values()].sort((a, b) => a.title.localeCompare(b.title));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Awards — Season ${season}`}
        description="Playoff scoring. Oscars fill in automatically from OMDB; fix anything here (saved rows are never overwritten). Golden Globes and Best Picture usually need entering by hand."
      />
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs">
            <tr>
              <th className="p-2">Movie</th>
              <th className="p-2">Globe wins</th>
              <th className="p-2">Oscar noms</th>
              <th className="p-2">Oscar wins</th>
              <th className="p-2">Best Picture</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {list.map((m) => {
              const a = awards.get(m.id);
              return (
                <tr key={m.id} className="border-t">
                  <td className="p-2">
                    {m.title}
                    {a?.manual && <span className="ml-1 text-xs text-primary">(edited)</span>}
                  </td>
                  <td colSpan={5} className="p-0">
                    <form action={saveAwardsAction} className="flex items-center gap-2 p-2">
                      <input type="hidden" name="movie_id" value={m.id} />
                      <input name="globe_wins" type="number" min={0} defaultValue={a?.globe_wins ?? 0} className="w-16 rounded border bg-transparent px-2 py-1" />
                      <input name="oscar_nominations" type="number" min={0} defaultValue={a?.oscar_nominations ?? 0} className="w-16 rounded border bg-transparent px-2 py-1" />
                      <input name="oscar_wins" type="number" min={0} defaultValue={a?.oscar_wins ?? 0} className="w-16 rounded border bg-transparent px-2 py-1" />
                      <input name="best_picture_win" type="checkbox" defaultChecked={a?.best_picture_win ?? false} className="size-4" />
                      <Button size="sm" type="submit" variant="outline">
                        Save
                      </Button>
                    </form>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td className="p-4 text-muted-foreground" colSpan={6}>
                  No rostered movies for this season yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
