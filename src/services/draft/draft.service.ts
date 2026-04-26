import { createClient } from "@/lib/supabase/server";
import { getDraftStrategy } from "./strategies";
import type { Draft, DraftPick, DraftWithPicks, CreateDraftInput, DraftPickWithMovie } from "@/types";

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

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
  if (USE_MOCK) {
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
  if (USE_MOCK) {
    const drafts = await getMockDrafts();
    return drafts.find((d) => d.id === draftId) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("drafts").select("*").eq("id", draftId).single();
  return data;
}

export async function getDraftWithPicks(draftId: string): Promise<DraftWithPicks | null> {
  if (USE_MOCK) {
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
  const { data } = await supabase.from("drafts").insert(input).select().single();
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
  movieId: string
): Promise<DraftPick | null> {
  if (USE_MOCK) {
    const picks = await getMockPicks();
    return picks[0];
  }
  const supabase = await createClient();

  // Determine next pick number
  const { count } = await supabase
    .from("draft_picks")
    .select("*", { count: "exact", head: true })
    .eq("draft_id", draftId);

  const draft = await getDraftById(draftId);
  if (!draft) return null;

  const pickIndex = count ?? 0;
  const strategy = getDraftStrategy(draft.format);
  const criticCount = draft.draft_order.length;

  const { data } = await supabase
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

  // Check if draft is complete
  const totalPicks = draft.rounds * criticCount;
  if ((count ?? 0) + 1 >= totalPicks) {
    await supabase
      .from("drafts")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", draftId);
  }

  return data;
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
  return strategy.getCriticForPick(pickIndex, draft.draft_order);
}

export async function getPicksWithMovies(draftId: string): Promise<DraftPickWithMovie[]> {
  if (USE_MOCK) {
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
    .select("*, movies(*), profiles(*)")
    .eq("draft_id", draftId)
    .order("pick_number");
  return (data ?? []) as unknown as DraftPickWithMovie[];
}
