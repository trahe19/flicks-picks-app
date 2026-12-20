import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfileById } from "@/services/auth.service";
import { seasonWindow } from "@/utils/season";
import { SCORING_BILLING_MAX } from "@/utils/talent";
import { AWARD_CATEGORIES } from "@/utils/playoffs";
import { addAwardResultAction, removeAwardResultAction, saveAwardsAction, setAwardWonAction } from "./actions";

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

  // Category results (new scoring): nominations + winners per category.
  const [{ data: results }, { data: credits }] = await Promise.all([
    admin.from("award_results").select("*").eq("season_year", season).order("show").order("category"),
    list.length
      ? admin.from("movie_credits").select("movie_id, person_id, role, billing, people(name)").in("movie_id", list.map((m) => m.id)).lte("billing", SCORING_BILLING_MAX)
      : Promise.resolve({ data: [] }),
  ]);
  type Cr = { movie_id: string; person_id: string; role: string; people: { name: string } | null };
  const creditList = ((credits ?? []) as unknown as Cr[]).filter((c) => c.people);
  const titleOf = (id: string) => movies.get(id)?.title ?? "Movie";
  const personName = (id: string | null) => (id ? creditList.find((c) => c.person_id === id)?.people?.name ?? "Person" : null);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Awards · Season ${season}`}
        description="Playoff scoring. Oscars fill in automatically from OMDB; fix anything here (saved rows are never overwritten). Golden Globes and Best Picture usually need entering by hand."
      />
      <section className="space-y-3 rounded-xl border p-4">
        <h3 className="font-semibold">Nominations and winners by category</h3>
        <p className="text-xs text-muted-foreground">
          Once anything is entered here for a season, playoffs score from these (every category, in tiers) instead of the totals below.
          Pick the person for acting and directing categories.
        </p>
        <form action={addAwardResultAction} className="flex flex-wrap items-center gap-2 text-sm">
          <input type="hidden" name="season" value={season} />
          <select name="category" required className="rounded border bg-transparent px-2 py-1">
            {AWARD_CATEGORIES.map((c) => (
              <option key={`${c.show}|${c.name}`} value={`${c.show}|${c.name}`}>
                {c.show === "oscars" ? "Oscars" : "Globes"}: {c.name}
              </option>
            ))}
          </select>
          <select name="movie" className="max-w-56 rounded border bg-transparent px-2 py-1">
            <option value="">Movie (movie categories)</option>
            {list.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
          <select name="person" className="max-w-64 rounded border bg-transparent px-2 py-1">
            <option value="">Person (acting / directing)</option>
            {creditList.map((c) => (
              <option key={`${c.movie_id}|${c.person_id}`} value={`${c.movie_id}|${c.person_id}`}>
                {c.people!.name} ({titleOf(c.movie_id)})
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1">
            <input name="won" type="checkbox" className="size-4" /> Won
          </label>
          <Button size="sm" type="submit">
            Add
          </Button>
        </form>
        <ul className="divide-y text-sm">
          {(results ?? []).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="w-16 text-xs text-muted-foreground">{r.show === "oscars" ? "Oscars" : "Globes"}</span>
              <span className="min-w-0 flex-1">
                {r.category}: {personName(r.person_id) ? `${personName(r.person_id)} (${titleOf(r.movie_id)})` : titleOf(r.movie_id)}
              </span>
              <form action={setAwardWonAction}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="won" value={String(!r.won)} />
                <Button size="sm" variant={r.won ? "default" : "outline"} type="submit">
                  {r.won ? "Won" : "Nominated"}
                </Button>
              </form>
              <form action={removeAwardResultAction}>
                <input type="hidden" name="id" value={r.id} />
                <Button size="sm" variant="ghost" type="submit">
                  Remove
                </Button>
              </form>
            </li>
          ))}
          {!(results ?? []).length && <li className="py-2 text-xs text-muted-foreground">Nothing entered for {season} yet.</li>}
        </ul>
      </section>

      <h3 className="font-semibold">Totals per movie (older scoring)</h3>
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
