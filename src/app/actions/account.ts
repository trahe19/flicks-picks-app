"use server";

import { revalidatePath } from "next/cache";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteAccount, setUsername } from "@/services/account.service";

/** Delete your account for good, sign out and go back to the front page. */
export async function deleteAccountAction(confirm: string): Promise<{ error?: string }> {
  if (confirm.trim().toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  try {
    await deleteAccount(user.id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't delete your account." };
  }
  await supabase.auth.signOut().catch(() => {});
  redirect("/?deleted=1");
}

export async function usernameAction(username: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in first." };
  try {
    await setUsername(user.id, username);
    revalidatePath(`/u/${user.id}`);
    revalidatePath("/profile");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save that username." };
  }
}
