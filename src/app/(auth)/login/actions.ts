"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signInWithPassword } from "@/services/auth.service";
import { emailForUsername, setUsername, usernameTaken, USERNAME_RE } from "@/services/account.service";
import { applyReferral } from "@/services/referral.service";

type State = { error?: string; sent?: string } | null;

const safeNext = (next: string) => (next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard");

async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "flicks-picks-app.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Sign in with an email or username and a password. */
export async function passwordSignInAction(_: State, formData: FormData): Promise<State> {
  const id = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!id || !password) return { error: "Enter your email or username and your password." };
  const email = id.includes("@") ? id : await emailForUsername(id);
  if (!email) return { error: "That username and password didn't work." };
  const result = await signInWithPassword(email, password);
  if (result.error) return { error: id.includes("@") ? result.error : "That username and password didn't work." };
  redirect(safeNext(String(formData.get("next") ?? "")));
}

/** Kept for older links: the test-account form. */
export const testSignInAction = passwordSignInAction;

/** Create an account with a username, email and password. */
export async function signUpAction(_: State, formData: FormData): Promise<State> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));
  if (!USERNAME_RE.test(username)) return { error: "Usernames are 3–20 letters, numbers or underscores." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (await usernameTaken(username)) return { error: "That username is taken." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: username, username }, emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) return { error: /registered|exists/i.test(error.message) ? "There's already an account with that email. Try signing in." : error.message };
  if (data.user) await setUsername(data.user.id, username).catch(() => {});
  if (data.session) {
    if (data.user) await applyReferral(data.user.id);
    redirect(`/welcome?next=${encodeURIComponent(next)}`);
  }
  return { sent: `Almost there: we sent a confirmation link to ${email}. Click it and you're in.` };
}

/** Email a password reset link. */
export async function forgotPasswordAction(_: State, formData: FormData): Promise<State> {
  const id = String(formData.get("identifier") ?? "").trim();
  const email = id.includes("@") ? id.toLowerCase() : await emailForUsername(id);
  // Same answer either way, so this can't be used to find out who has an account.
  const done = { sent: "If there's an account for that, a reset link is on its way. Check your email." };
  if (!email) return done;
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${await origin()}/auth/callback?next=/reset-password` });
  return done;
}

/** Set a new password (from the reset link, or while signed in). */
export async function updatePasswordAction(_: State, formData: FormData): Promise<State> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/dashboard");
}
