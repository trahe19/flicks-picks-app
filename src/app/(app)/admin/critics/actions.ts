"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { setPremium } from "@/services/premium.service";

export async function setPremiumAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await getProfileById(user.id))?.is_admin) throw new Error("Admins only");
  await setPremium(String(formData.get("id")), formData.get("on") === "true");
  revalidatePath("/admin/critics");
}
