"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { runDailyJob, type DailyJobResult } from "@/services/jobs.service";
import { importCareers, loadCareerStats } from "@/services/talent-career.service";
import { backfillYear, confirmUsReleases, recomputeFantasyPoints, loadYearStats } from "@/services/catalog.service";

async function assertAppAdmin(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Not signed in";
  const profile = await getProfileById(user.id);
  return profile?.is_admin ? null : "Admins only";
}

export async function runUpdateNowAction(
  forceCatalog: boolean
): Promise<{ error?: string; result?: DailyJobResult }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const result = await runDailyJob({ forceCatalog });
    revalidatePath("/admin/movies");
    return { result };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

/** Load one past year into the movie catalog (the admin page calls this year by year). */
export async function backfillYearAction(year: number): Promise<{ error?: string; saved?: number }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const r = await backfillYear(year);
    return r.errors.length ? { error: r.errors[0], saved: r.saved } : { saved: r.saved };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Backfill failed" };
  }
}

/** Check a batch of upcoming movies for their US release (the admin page loops until none are left). */
export async function confirmUsReleasesAction(): Promise<{ error?: string; checked?: number; remaining?: number }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const r = await confirmUsReleases(120);
    revalidatePath("/admin/movies");
    return { checked: r.checked, remaining: r.remaining, ...(r.errors[0] ? { error: r.errors[0] } : {}) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Check failed" };
  }
}

/** Store FlicksPoints on every movie with stats (rankings + "FlicksPoints" sort). */
export async function recomputePointsAction(): Promise<{ error?: string; done?: number }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const done = await recomputeFantasyPoints();
    revalidatePath("/top");
    return { done };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed" };
  }
}

/** Load box office/reviews (and lead credits) for a batch of one past year's movies. */
export async function loadYearStatsAction(year: number): Promise<{ error?: string; loaded?: number; remaining?: number }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const r = await loadYearStats(year);
    return { loaded: r.loaded, remaining: r.remaining, ...(r.errors[0] && !r.loaded ? { error: r.errors[0] } : {}) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed" };
  }
}

/** Load a batch of actors' and directors' whole filmographies (TMDB only; the page loops). */
export async function importCareersAction(): Promise<{ error?: string; checked?: number; remaining?: number }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const r = await importCareers(60);
    return { checked: r.checked, remaining: r.remaining, ...(r.errors[0] && !r.checked ? { error: r.errors[0] } : {}) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed" };
  }
}

/** Load box office/reviews for a batch of career movies (uses the daily movie-data limit). */
export async function loadCareerStatsAction(): Promise<{ error?: string; loaded?: number; remaining?: number }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const r = await loadCareerStats(25);
    return { loaded: r.loaded, remaining: r.remaining, ...(r.errors[0] && !r.loaded ? { error: r.errors[0] } : {}) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed" };
  }
}
