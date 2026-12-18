import { createClient } from "@/lib/supabase/server";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshMovieStats, ensureSnapshots } from "@/services/catalog.service";
import { scoreMonth } from "@/services/scoring.service";
import { draftPoolStart, seasonWindow } from "@/utils/season";
import { logActivity } from "@/services/activity.service";
import { getBotIds } from "@/services/bot.service";
import { POOL_MIN_POPULARITY, POOL_LANGUAGE_FILTER } from "@/services/movie.service";
import { currentPeriodStart } from "@/utils/season";
import { getDraftStrategy } from "./strategies";
import { generateMatchupSchedule } from "@/services/matchup.service";
import type { Draft, DraftPick, DraftWithPicks, CreateDraftInput, DraftPickWithMovie } from "@/types";

import { USE_MOCK, USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";

// ── Mock helpers ─────────────────────────────────────────────────────────────

async function getMockDrafts(): Promise<Draft[]> {
  const data = await import("@/mocks/data/drafts.json");
  return data.default as Draft[];
}

async function getMockPicks(): Promise<DraftPick[]> {
  const data = await import("@/mocks/data/draft_picks.json");
  return data.default as DraftPick[];
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function getDraftByGuild(guildId: string, seasonYear: number): Promise<Draft | null> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const drafts = await getMockDrafts();
    return drafts.find((d) => d.guild_id === guildId && d.season_year === seasonYear) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("drafts")
    .select("*")
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  return data;
}

export async function getDraftById(draftId: string): Promise<Draft | null> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const drafts = await getMockDrafts();
    return drafts.find((d) => d.id === draftId) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("drafts").select("*").eq("id", draftId).single();
  return data;
}

export async function getDraftWithPicks(draftId: string): Promise<DraftWithPicks | null> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const [drafts, picks] = await Promise.all([getMockDrafts(), getMockPicks()]);
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft) return null;
    return { ...draft, picks: picks.filter((p) => p.draft_id === draftId) };
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("drafts")
    .select("*, draft_picks(*)")
    .eq("id", draftId)
    .single();
  return data as DraftWithPicks | null;
}

export async function createDraft(input: CreateDraftInput): Promise<Draft | null> {
  if (USE_MOCK) {
    const drafts = await getMockDrafts();
    return drafts[0];
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("drafts")
    .insert({
      guild_id: input.guild_id,
      season_year: input.season_year,
      format: input.format,
      draft_order: input.draft_order,
      rounds: input.rounds,
      time_per_pick_seconds: input.time_per_pick_seconds,
      scheduled_at: input.scheduled_at ?? null,
      status: "pending" as const,
      started_at: null,
      completed_at: null,
      draftable_type: "movie" as const,
    })
    .select()
    .single();
  if (error) console.error("[draft] createDraft failed:", error.code, error.message);
  return data;
}

export async function startDraft(draftId: string): Promise<Draft | null> {
  if (USE_MOCK) {
    const drafts = await getMockDrafts();
    return { ...drafts[0], status: "active" };
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("drafts")
    .update({ status: "active", started_at: new Date().toISOString() })
    .eq("id", draftId)
    .eq("status", "pending")
    .select()
    .single();
  return data;
}

export async function recordPick(
  draftId: string,
  criticId: string,
  movieId: string,
  opts: { asSystem?: boolean } = {}
): Promise<DraftPick | null> {
  if (USE_MOCK) {
    const picks = await getMockPicks();
    return picks[0];
  }
  // asSystem: auto-pick on behalf of a critic whose clock ran out. RLS only lets
  // critics insert their own picks, so the system path uses the service client.
  // Turn order is still enforced below either way.
  const supabase = opts.asSystem ? createAdminClient() : await createClient();

  const draft = opts.asSystem ? await getDraftByIdAdmin(draftId) : await getDraftById(draftId);
  if (!draft) throw new Error("Draft not found");
  if (draft.status !== "active") throw new Error("This draft is not active");

  // Determine next pick number
  const { count } = await supabase
    .from("draft_picks")
    .select("*", { count: "exact", head: true })
    .eq("draft_id", draftId);

  const pickIndex = count ?? 0;
  const strategy = getDraftStrategy(draft.format);
  const criticCount = draft.draft_order.length;
  const totalPicks = draft.rounds * criticCount;

  if (pickIndex >= totalPicks) throw new Error("All picks have been made");

  // Server-side turn check — never trust the client about whose turn it is
  const onTheClock = strategy.getCriticForPick(pickIndex, draft.draft_order, draft.rounds);
  if (onTheClock !== criticId) throw new Error("It's not your turn");

  // The movie must be in this draft's pool (this season, not yet opened when the pool starts).
  const { data: movie } = await createAdminClient().from("movies").select("release_date").eq("id", movieId).maybeSingle();
  const poolFrom = draftPoolStart(draft.season_year);
  if (!movie?.release_date || movie.release_date < poolFrom || movie.release_date > seasonWindow(draft.season_year).to) {
    throw new Error("That movie isn't in this draft's pool.");
  }

  // UNIQUE (draft_id, pick_number) and (draft_id, movie_id) guard against
  // double-submits and two critics grabbing the same movie at once.
  const { data, error } = await supabase
    .from("draft_picks")
    .insert({
      draft_id: draftId,
      critic_id: criticId,
      movie_id: movieId,
      pick_number: pickIndex + 1,
      round: strategy.getRound(pickIndex, criticCount),
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") throw new Error("That pick was just taken — refresh and try again");
    throw new Error(error.message);
  }

  await addPickToRoster(draft.guild_id, criticId, draft.season_year, movieId);

  // Draft complete → close it out and build the season's matchup schedule
  if (pickIndex + 1 >= totalPicks) {
    await completeDraft(draft);
  }

  return data;
}

async function getDraftByIdAdmin(draftId: string): Promise<Draft | null> {
  const { data } = await createAdminClient().from("drafts").select("*").eq("id", draftId).single();
  return data;
}

/**
 * If the current pick's clock has expired, auto-picks the most anticipated
 * available movie for the critic on the clock. Safe to call from every client:
 * the UNIQUE (draft_id, pick_number) constraint means only one call wins.
 * Returns true if a pick was made.
 */
export async function autoPickIfExpired(draftId: string, seasonYear: number): Promise<boolean> {
  if (USE_MOCK) return false;
  const admin = createAdminClient();
  const draft = await getDraftByIdAdmin(draftId);
  if (!draft || draft.status !== "active") return false;

  const { data: lastPick } = await admin
    .from("draft_picks")
    .select("pick_number, picked_at")
    .eq("draft_id", draftId)
    .order("pick_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const clockStart = lastPick?.picked_at ?? draft.started_at;
  if (!clockStart) return false;
  const elapsed = (Date.now() - new Date(clockStart).getTime()) / 1000;
  if (elapsed < draft.time_per_pick_seconds) return false;

  const pickIndex = lastPick?.pick_number ?? 0;
  const strategy = getDraftStrategy(draft.format);
  const criticId = strategy.getCriticForPick(pickIndex, draft.draft_order, draft.rounds);

  // Best available = most popular upcoming season release not yet picked
  const { data: picked } = await admin.from("draft_picks").select("movie_id").eq("draft_id", draftId);
  const pickedIds = new Set((picked ?? []).map((p) => p.movie_id));
  const from = draftPoolStart(seasonYear);
  const { data: candidates } = await admin
    .from("movies")
    .select("id")
    .gte("release_date", from)
    .lte("release_date", seasonWindow(seasonYear).to)
    // Same filters as the draft pool so auto-picks never take a hidden movie
    .gte("popularity", POOL_MIN_POPULARITY)
    .or(POOL_LANGUAGE_FILTER)
    .order("popularity", { ascending: false })
    .limit(pickedIds.size + 5);
  const best = (candidates ?? []).find((m) => !pickedIds.has(m.id));
  if (!best) return false;

  try {
    await recordPick(draftId, criticId, best.id, { asSystem: true });
    return true;
  } catch {
    return false; // someone else's call (or a real pick) got there first
  }
}

/**
 * While a practice bot is on the clock, make its pick right away. Bots choose
 * at random among the 3 most anticipated movies still available, so practice
 * drafts don't all play out the same. Stops at the first human pick.
 * Returns how many bot picks were made.
 */
export async function runBotPicks(draftId: string, seasonYear: number): Promise<number> {
  if (USE_MOCK) return 0;
  const admin = createAdminClient();
  let made = 0;

  for (let guard = 0; guard < 500; guard++) {
    const draft = await getDraftByIdAdmin(draftId);
    if (!draft || draft.status !== "active") break;

    const { count } = await admin
      .from("draft_picks")
      .select("*", { count: "exact", head: true })
      .eq("draft_id", draftId);
    const pickIndex = count ?? 0;
    if (pickIndex >= draft.rounds * draft.draft_order.length) break;

    const criticId = getDraftStrategy(draft.format).getCriticForPick(pickIndex, draft.draft_order, draft.rounds);
    const bots = await getBotIds([criticId]);
    if (!bots.has(criticId)) break; // a human is up

    const { data: picked } = await admin.from("draft_picks").select("movie_id").eq("draft_id", draftId);
    const pickedIds = new Set((picked ?? []).map((p) => p.movie_id));
    const from = draftPoolStart(seasonYear);
    const { data: candidates } = await admin
      .from("movies")
      .select("id")
      .gte("release_date", from)
      .lte("release_date", seasonWindow(seasonYear).to)
      .gte("popularity", POOL_MIN_POPULARITY)
      .or(POOL_LANGUAGE_FILTER)
      .order("popularity", { ascending: false })
      .limit(pickedIds.size + 3);
    const available = (candidates ?? []).filter((m) => !pickedIds.has(m.id)).slice(0, 3);
    if (available.length === 0) break;
    const choice = available[Math.floor(Math.random() * available.length)];

    try {
      await recordPick(draftId, criticId, choice.id, { asSystem: true });
      made++;
    } catch {
      break; // someone else's call got there first; they'll continue the chain
    }
  }
  return made;
}

/** Puts a drafted movie on the critic's season roster (creating the roster if needed). */
async function addPickToRoster(
  guildId: string,
  criticId: string,
  seasonYear: number,
  movieId: string
): Promise<void> {
  // Service client: the roster row may need creating and RLS only lets the
  // critic write their own; the pick has already been validated above.
  const admin = createAdminClient();
  const { data: roster, error } = await admin
    .from("rosters")
    .upsert(
      { guild_id: guildId, critic_id: criticId, season_year: seasonYear },
      { onConflict: "guild_id,critic_id,season_year" }
    )
    .select("id")
    .single();
  if (error || !roster) throw new Error(error?.message ?? "Could not load roster");

  const { error: rmError } = await admin
    .from("roster_movies")
    .upsert(
      { roster_id: roster.id, movie_id: movieId, acquired_via: "draft" },
      { onConflict: "roster_id,movie_id", ignoreDuplicates: true }
    );
  if (rmError) throw new Error(rmError.message);
}

async function completeDraft(draft: Draft): Promise<void> {
  // Service client: the last picker usually isn't the guild owner, and
  // matchups_insert RLS only allows owners/admins.
  const admin = createAdminClient();
  await admin
    .from("drafts")
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", draft.id);

  await generateMatchupSchedule(draft.guild_id, [...draft.draft_order], draft.season_year, admin);
  await logActivity(draft.guild_id, null, "draft_completed", "The draft is complete. Set your lineups, and good luck this season!");

  // After the response is sent: load stats for the drafted movies, set this
  // month's starting line, and post first live scores — no waiting for the
  // nightly job.
  after(async () => {
    try {
      const { data: picks } = await admin.from("draft_picks").select("movie_id").eq("draft_id", draft.id);
      const movieIds = (picks ?? []).map((p) => p.movie_id);
      await refreshMovieStats(movieIds);
      await ensureSnapshots(currentPeriodStart(), movieIds);
      await scoreMonth(draft.season_year, new Date().getUTCMonth() + 1, { final: false });
    } catch (e) {
      console.error("[draft] post-draft scoring failed", e);
    }
  });
}

export async function getCurrentPicker(draft: Draft): Promise<string | null> {
  if (draft.status !== "active") return null;
  const supabase = await createClient();
  const { count } = await supabase
    .from("draft_picks")
    .select("*", { count: "exact", head: true })
    .eq("draft_id", draft.id);

  const pickIndex = count ?? 0;
  const strategy = getDraftStrategy(draft.format);
  return strategy.getCriticForPick(pickIndex, draft.draft_order, draft.rounds);
}

export async function getPicksWithMovies(draftId: string): Promise<DraftPickWithMovie[]> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const { default: moviesRaw } = await import("@/mocks/data/movies.json");
    const { default: profilesRaw } = await import("@/mocks/data/profiles.json");
    const picks = await getMockPicks();
    return picks
      .filter((p) => p.draft_id === draftId)
      .map((p) => ({
        ...p,
        movie: moviesRaw.find((m) => m.id === p.movie_id) as typeof moviesRaw[0],
        critic: profilesRaw.find((c) => c.id === p.critic_id) as typeof profilesRaw[0],
      }));
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("draft_picks")
    // Alias the joins to the shape the UI expects (pick.movie / pick.critic)
    .select("*, movie:movies(*), critic:profiles(id, display_name, avatar_url)")
    .eq("draft_id", draftId)
    .order("pick_number");
  return (data ?? []) as unknown as DraftPickWithMovie[];
}
