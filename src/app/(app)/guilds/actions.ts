"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { joinGuildByInviteCode } from "@/services/guild.service";
import { z } from "zod";

const joinSchema = z.object({
  code: z.string().min(1, "Enter an invite code").max(30),
});

async function getCurrentUserId(): Promise<string | null> {
  if (USE_MOCK) return MOCK_USER_ID;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function joinGuildAction(
  code: string
): Promise<{ error?: string; guildId?: string }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };

  const parsed = joinSchema.safeParse({ code: code.trim().toUpperCase() });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid code" };

  const result = await joinGuildByInviteCode(userId, parsed.data.code);
  if ("error" in result) return { error: result.error };

  revalidatePath("/guilds");
  return { guildId: result.guild.id };
}
