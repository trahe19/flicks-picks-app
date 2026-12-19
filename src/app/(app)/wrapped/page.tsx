import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { latestWrappedYear } from "@/services/wrapped.service";

/** /wrapped → your newest Wrapped (admins preview this year's before it drops). */
export default async function MyWrapped() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const admin = !!(await getProfileById(user.id))?.is_admin;
  const year = admin ? new Date().getUTCFullYear() + (new Date().getUTCMonth() === 11 ? 1 : 0) : latestWrappedYear();
  redirect(`/wrapped/${user.id}/${year}`);
}
