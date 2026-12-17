"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfileById } from "@/services/auth.service";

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
