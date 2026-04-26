import { createClient } from "@/lib/supabase/server";
import type { Profile, UpdateProfileInput } from "@/types";

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

// ── Mock helpers ─────────────────────────────────────────────────────────────

async function getMockProfiles(): Promise<Profile[]> {
  const data = await import("@/mocks/data/profiles.json");
  return data.default as Profile[];
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function getProfileById(id: string): Promise<Profile | null> {
  if (USE_MOCK) {
    const profiles = await getMockProfiles();
    return profiles.find((p) => p.id === id) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", id).single();
  return data;
}

export async function upsertProfile(
  id: string,
  input: Partial<Profile>
): Promise<Profile | null> {
  if (USE_MOCK) {
    const profiles = await getMockProfiles();
    return profiles.find((p) => p.id === id) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .upsert({ id, ...input, updated_at: new Date().toISOString() })
    .select()
    .single();
  return data;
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
    // Deleting the profile cascades. Also delete the auth user.
    await supabase.auth.admin.deleteUser(id);
  }
  return !error;
}

export async function getAllProfiles(): Promise<Profile[]> {
  if (USE_MOCK) return getMockProfiles();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").order("display_name");
  return data ?? [];
}
