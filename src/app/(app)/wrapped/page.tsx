import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { latestWrappedYear } from "@/services/wrapped.service";
import { isPremium } from "@/services/premium.service";

/** /wrapped → your newest Wrapped (admins preview this year's before it drops). */
export default async function MyWrapped() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const admin = !!(await getProfileById(user.id))?.is_admin;
  const now = new Date();
  const earlyYear = now.getUTCMonth() === 11 && now.getUTCDate() < 3 && (await isPremium(user.id)) ? now.getUTCFullYear() : null;
  const year = admin ? now.getUTCFullYear() + (now.getUTCMonth() === 11 ? 1 : 0) : earlyYear ?? latestWrappedYear();
  redirect(`/wrapped/${user.id}/${year}`);
}
