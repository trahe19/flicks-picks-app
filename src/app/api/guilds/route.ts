import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createGuild } from "@/services/guild.service";
import { z } from "zod";
import { currentSeasonYear } from "@/utils/season";

const schema = z.object({
  name: z.string().min(3).max(60),
  description: z.string().max(200).optional(),
  season_year: z.coerce.number().int().min(2024).max(2030).default(currentSeasonYear()),
  draft_format: z.enum(["snake", "linear", "auction"]).default("snake"),
  max_roster_size: z.coerce.number().int().min(4).max(20).default(10),
});

export async function POST(request: Request) {
  const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

  let ownerId = "mock-user-1";
  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    ownerId = user.id;
  }

  const body = await request.json();
  const result = schema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ error: result.error.flatten() }, { status: 422 });
  }

  try {
    const guild = await createGuild(ownerId, result.data);
    return NextResponse.json(guild, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create guild";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
