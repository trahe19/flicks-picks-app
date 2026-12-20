"use server";

import { redirect } from "next/navigation";
import { signInWithPassword } from "@/services/auth.service";

/** Test-account sign-in (email + password). The page decides when to show the form. */
export async function testSignInAction(_: { error?: string } | null, formData: FormData): Promise<{ error?: string }> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter the email and password." };
  const result = await signInWithPassword(email, password);
  if (result.error) return result;
  const next = String(formData.get("next") ?? "");
  // Only same-site paths, never an outside URL.
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}
