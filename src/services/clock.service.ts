/** Server helpers for guild clocks (see utils/clock). SERVER-ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";
import { clockFor } from "@/utils/clock";

type Admin = ReturnType<typeof createAdminClient>;

/** "Now" for a guild: its simulated date for simulation guilds, otherwise the real time. */
export async function guildNow(guildId: string, admin: Admin = createAdminClient()): Promise<Date> {
  const { data } = await admin.from("guilds").select("sim_date").eq("id", guildId).maybeSingle();
  return clockFor(data?.sim_date ?? null);
}

/** Simulation guild ids. The nightly job skips these: they only move when their owner advances them. */
export async function simGuildIds(admin: Admin = createAdminClient()): Promise<Set<string>> {
  const { data } = await admin.from("guilds").select("id").eq("is_simulation", true);
  return new Set((data ?? []).map((g) => g.id));
}
