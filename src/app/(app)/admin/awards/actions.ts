"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfileById } from "@/services/auth.service";
import { findCategory } from "@/utils/playoffs";

export async function saveAwardsAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !(await getProfileById(user.id))?.is_admin) throw new Error("Admins only");
  const n = (k: string) => Math.max(0, parseInt(String(formData.get(k) ?? "0"), 10) || 0);
  await createAdminClient()
    .from("movie_awards")
    .upsert(
      {
        movie_id: String(formData.get("movie_id")),
        globe_wins: n("globe_wins"),
        oscar_nominations: n("oscar_nominations"),
        oscar_wins: n("oscar_wins"),
        best_picture_win: formData.get("best_picture_win") === "on",
        manual: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "movie_id" }
    );
  revalidatePath("/admin/awards");
}

async function assertAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !(await getProfileById(user.id))?.is_admin) throw new Error("Admins only");
}

/** Add a nomination (or a win) in one category: "show|category", and "movieId" or "movieId|personId". */
export async function addAwardResultAction(formData: FormData): Promise<void> {
  await assertAdmin();
  const [show, category] = String(formData.get("category") ?? "").split("|");
  const c = findCategory(show, category);
  if (!c) throw new Error("Pick a category");
  const pick = String(formData.get(c.person ? "person" : "movie") ?? "");
  const [movie_id, person_id] = pick.split("|");
  if (!movie_id || (c.person && !person_id)) throw new Error(c.person ? "Pick a person" : "Pick a movie");
  await createAdminClient().from("award_results").insert({
    season_year: Number(formData.get("season")),
    show: c.show,
    category: c.name,
    tier: c.tier,
    movie_id,
    person_id: c.person ? person_id : null,
    won: formData.get("won") === "on",
  });
  revalidatePath("/admin/awards");
}

export async function setAwardWonAction(formData: FormData): Promise<void> {
  await assertAdmin();
  await createAdminClient().from("award_results").update({ won: formData.get("won") === "true" }).eq("id", String(formData.get("id")));
  revalidatePath("/admin/awards");
}

export async function removeAwardResultAction(formData: FormData): Promise<void> {
  await assertAdmin();
  await createAdminClient().from("award_results").delete().eq("id", String(formData.get("id")));
  revalidatePath("/admin/awards");
}
