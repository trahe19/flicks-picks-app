import { createClient } from "@/lib/supabase/server";
import { USE_MOCK } from "@/lib/flags";
import { updateProfile } from "@/services/auth.service";

const BUCKET = "avatars";
const MAX_BYTES = 2 * 1024 * 1024; // matches the bucket's file_size_limit
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/**
 * Uploads a profile photo and points profiles.avatar_url at it.
 * Uses the user-scoped client, so storage RLS only allows writing to
 * avatars/<userId>/ (see migration 20261219010000_avatars_bucket.sql).
 */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  if (!ALLOWED.includes(file.type)) throw new Error("Use a JPG, PNG or WebP photo.");
  if (file.size > MAX_BYTES) throw new Error("That photo is too large (2 MB max).");
  if (USE_MOCK) return "";

  const supabase = await createClient();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  // New file name each time so browsers/CDN don't keep showing the old photo.
  const path = `${userId}/${Date.now()}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw new Error("Upload failed. Try again.");

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  await updateProfile(userId, { avatar_url: data.publicUrl });

  // Clean up older photos for this user (best effort).
  const { data: existing } = await supabase.storage.from(BUCKET).list(userId);
  const stale = (existing ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== path);
  if (stale.length) await supabase.storage.from(BUCKET).remove(stale);

  return data.publicUrl;
}
