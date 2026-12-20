import { createClient, createServiceClient } from "@/lib/supabase/server";
import { USE_MOCK, USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import type { Profile, UpdateProfileInput } from "@/types";

async function getMockProfiles(): Promise<Profile[]> {
  const data = await import("@/mocks/data/profiles.json");
  return data.default as Profile[];
}

export async function getProfileById(id: string): Promise<Profile | null> {
  if (USE_MOCK) {
    const profiles = await getMockProfiles();
    return profiles.find((p) => p.id === id) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", id).single();
  return data;
}

export async function getProfilesByIds(ids: string[]): Promise<Profile[]> {
  if (!ids.length) return [];
  if (USE_MOCK_SUPPORTING_DATA) {
    const profiles = await getMockProfiles();
    return profiles.filter((p) => ids.includes(p.id));
  }
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").in("id", ids);
  return data ?? [];
}

export async function updateProfile(
  id: string,
  input: UpdateProfileInput
): Promise<Profile | null> {
  if (USE_MOCK) {
    const profiles = await getMockProfiles();
    const profile = profiles.find((p) => p.id === id);
    return profile ? { ...profile, ...input } : null;
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  return data;
}

export async function deleteProfile(id: string): Promise<boolean> {
  if (USE_MOCK) return true;
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").delete().eq("id", id);
  if (!error) {
    // auth.admin requires the service role key — the regular client uses the publishable key
    const serviceClient = await createServiceClient();
    await serviceClient.auth.admin.deleteUser(id);
  }
  return !error;
}

export async function getAllProfiles(): Promise<Profile[]> {
  if (USE_MOCK) return getMockProfiles();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").order("display_name");
  return data ?? [];
}

/**
 * Email + password sign-in. Only the test account uses it (the login page shows
 * the form on preview deployments or with ?test=1); everyone else signs in with Google.
 */
export async function signInWithPassword(email: string, password: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  return error ? { error: "That email and password didn't work." } : {};
}
