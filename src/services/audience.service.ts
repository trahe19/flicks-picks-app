/**
 * Optional "about you" answers (age range, gender, genres, habits). SERVER-ONLY.
 * Stored in profile_private (service role only), never on the public profile, and only
 * ever shown to admins as counts. Every field is optional.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

export const AGE_RANGES = ["13-17", "18-24", "25-34", "35-44", "45-54", "55+", "na"] as const;
export const GENDERS = ["woman", "man", "nonbinary", "self", "na"] as const;
export const THEATER_FREQ = ["weekly", "monthly", "few_year", "rarely"] as const;
export const HOW_HEARD = ["friend", "tiktok", "instagram", "letterboxd", "reddit", "search", "other"] as const;
export const STREAMING = ["Netflix", "Max", "Disney+", "Prime Video", "Hulu", "Apple TV+", "Peacock", "Paramount+"] as const;
export const GENRES = ["Action", "Comedy", "Drama", "Horror", "Sci-Fi", "Thriller", "Romance", "Animation", "Documentary", "Fantasy", "Crime", "Indie"] as const;

export interface AboutYou {
  age_range?: string | null;
  gender?: string | null;
  fav_genres?: string[];
  theater_freq?: string | null;
  streaming?: string[];
  how_heard?: string | null;
}

const pick = <T extends readonly string[]>(v: unknown, allowed: T): T[number] | null => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T[number]) : null);
const pickMany = (v: unknown, allowed: readonly string[], max: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && allowed.includes(x)))].slice(0, max) : []);

export async function saveAboutYou(userId: string, input: AboutYou): Promise<void> {
  const row = {
    user_id: userId,
    age_range: pick(input.age_range, AGE_RANGES),
    gender: pick(input.gender, GENDERS),
    fav_genres: pickMany(input.fav_genres, GENRES, 6),
    theater_freq: pick(input.theater_freq, THEATER_FREQ),
    streaming: pickMany(input.streaming, STREAMING, 8),
    how_heard: pick(input.how_heard, HOW_HEARD),
    updated_at: new Date().toISOString(),
  };
  const { error } = await (createAdminClient() as unknown as SupabaseClient).from("profile_private").upsert(row, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}
