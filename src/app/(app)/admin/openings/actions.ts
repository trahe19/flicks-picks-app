"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { setOpeningWeekend } from "@/services/predictions.service";

export async function saveOpeningAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await getProfileById(user.id))?.is_admin) throw new Error("Admins only");
  const millions = Number(String(formData.get("actual_m") ?? "").replace(/[^0-9.]/g, ""));
  await setOpeningWeekend(String(formData.get("movie_id")), millions * 1e6);
  revalidatePath("/admin/openings");
  revalidatePath("/arcade/box-office");
}
