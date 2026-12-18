"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { scoreMonth } from "@/services/scoring.service";
import { periodStartFor } from "@/utils/season";
import { rosterSizeFor } from "@/utils/lineup";
import type { ScoringRules } from "@/utils/scoring-rules";
import { setStarter } from "@/services/lineup.service";
import { placeBid, cancelBid, dropMovie } from "@/services/vault.service";
import { proposeTrade, respondToTrade, cancelTrade, vetoTrade } from "@/services/trade.service";

type Result = { error?: string };

async function userId(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function run(guildId: string, fn: (uid: string) => Promise<unknown>, paths: string[]): Promise<Result> {
  const uid = await userId();
  if (!uid) return { error: "Please sign in again." };
  try {
    await fn(uid);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
  for (const p of paths) revalidatePath(`/guilds/${guildId}${p}`);
  return {};
}

const ROSTER_PATHS = ["/lineup", "/roster", "/vault", "/trades"];

export async function setStarterAction(guildId: string, movieId: string, start: boolean) {
  return run(guildId, (uid) => setStarter(guildId, uid, movieId, start), ["/lineup"]);
}

export async function placeBidAction(guildId: string, addId: string, amount: number, dropId: string | null) {
  return run(guildId, (uid) => placeBid(guildId, uid, addId, amount, dropId), ["/vault"]);
}

export async function cancelBidAction(guildId: string, bidId: string) {
  return run(guildId, (uid) => cancelBid(guildId, uid, bidId), ["/vault"]);
}

export async function dropMovieAction(guildId: string, movieId: string) {
  return run(guildId, (uid) => dropMovie(guildId, uid, movieId), ROSTER_PATHS);
}

export async function proposeTradeAction(guildId: string, recipientId: string, giveIds: string[], getIds: string[], note?: string) {
  return run(guildId, (uid) => proposeTrade(guildId, uid, recipientId, giveIds, getIds, note), ["/trades"]);
}

export async function respondTradeAction(guildId: string, tradeId: string, accept: boolean) {
  return run(guildId, (uid) => respondToTrade(guildId, uid, tradeId, accept), ["/trades"]);
}

export async function cancelTradeAction(guildId: string, tradeId: string) {
  return run(guildId, (uid) => cancelTrade(guildId, uid, tradeId), ["/trades"]);
}

export async function vetoTradeAction(guildId: string, tradeId: string) {
  return run(guildId, (uid) => vetoTrade(guildId, uid, tradeId), ["/trades"]);
}

export async function setTeamNameAction(guildId: string, teamName: string) {
  return run(
    guildId,
    async (uid) => {
      const name = teamName.trim().slice(0, 40);
      const { error } = await createAdminClient()
        .from("guild_critics")
        .update({ team_name: name || null })
        .eq("guild_id", guildId)
        .eq("critic_id", uid);
      if (error) throw new Error(error.message);
    },
    ["", "/lineup", "/matchups", "/roster"]
  );
}

export async function setOwnerNoteAction(guildId: string, note: string) {
  return run(
    guildId,
    async (uid) => {
      const admin = createAdminClient();
      const { data: guild } = await admin.from("guilds").select("owner_id").eq("id", guildId).single();
      if (guild?.owner_id !== uid) throw new Error("Only the commissioner can post the guild note.");
      const { error } = await admin.from("guilds").update({ owner_note: note.trim().slice(0, 500) || null }).eq("id", guildId);
      if (error) throw new Error(error.message);
    },
    [""]
  );
}

export async function leaveGuildAction(guildId: string) {
  return run(
    guildId,
    async (uid) => {
      const admin = createAdminClient();
      const [{ data: guild }, { data: drafts }] = await Promise.all([
        admin.from("guilds").select("owner_id").eq("id", guildId).single(),
        admin.from("drafts").select("status").eq("guild_id", guildId).in("status", ["active", "completed"]).limit(1),
      ]);
      if (guild?.owner_id === uid) throw new Error("The commissioner can't leave. Delete the guild instead.");
      if (drafts?.length) throw new Error("You can't leave once the draft has started.");
      const { error } = await admin.from("guild_critics").delete().eq("guild_id", guildId).eq("critic_id", uid);
      if (error) throw new Error(error.message);
    },
    [""]
  );
}

/**
 * Commissioner: scoring switches (any time; applies to months not yet final) and
 * roster shape (bench spots, starters per month; locked once the draft starts).
 */
export async function updateLeagueRulesAction(
  guildId: string,
  input: { rules?: ScoringRules; bench_size?: number; max_starters_per_month?: number }
) {
  return run(
    guildId,
    async (uid) => {
      const admin = createAdminClient();
      const [{ data: guild }, { data: started }] = await Promise.all([
        admin.from("guilds").select("owner_id, scoring_config, season_year").eq("id", guildId).single(),
        admin.from("drafts").select("id").eq("guild_id", guildId).in("status", ["active", "completed"]).limit(1),
      ]);
      if (!guild || guild.owner_id !== uid) throw new Error("Only the commissioner can change league settings.");
      const patch: Record<string, unknown> = {};
      if (input.rules) {
        const anyOn = Object.values(input.rules.categories).some(Boolean) || Object.values(input.rules.bonuses).some(Boolean);
        if (!anyOn) throw new Error("Keep at least one way to score points turned on.");
        patch.scoring_config = { ...(guild.scoring_config ?? {}), rules: input.rules };
      }
      if (input.bench_size !== undefined || input.max_starters_per_month !== undefined) {
        if (started?.length) throw new Error("Roster settings lock once the draft starts.");
        if (input.bench_size !== undefined) {
          if (input.bench_size < 0 || input.bench_size > 10) throw new Error("Bench must be 0–10 spots.");
          patch.bench_size = Math.round(input.bench_size);
        }
        if (input.max_starters_per_month !== undefined) {
          if (input.max_starters_per_month < 1 || input.max_starters_per_month > 5) throw new Error("Starters must be 1–5 per month.");
          patch.max_starters_per_month = Math.round(input.max_starters_per_month);
        }
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await admin.from("guilds").update(patch as any).eq("id", guildId);
      if (error) throw new Error(error.message);

      // A scheduled draft shows its round count, so keep it in step with the new bench size.
      if (patch.bench_size !== undefined) {
        await admin
          .from("drafts")
          .update({ rounds: rosterSizeFor(guild.season_year, new Date(), patch.bench_size as number) })
          .eq("guild_id", guildId)
          .eq("status", "pending");
      }

      // Re-score months that aren't final so the change shows right away.
      if (input.rules) {
        const { data: open } = await admin
          .from("matchups")
          .select("month")
          .eq("guild_id", guildId)
          .eq("season_year", guild.season_year)
          .eq("is_final", false);
        const today = new Date().toISOString().slice(0, 10);
        for (const month of [...new Set((open ?? []).map((m) => m.month))]) {
          if (periodStartFor(guild.season_year, month) <= today) await scoreMonth(guild.season_year, month, { final: false });
        }
      }
    },
    ["", "/settings", "/matchups", "/draft"]
  );
}
