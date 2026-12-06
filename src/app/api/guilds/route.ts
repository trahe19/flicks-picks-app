import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createGuild } from "@/services/guild.service";
import { createGuildApiSchema } from "@/lib/schemas/guild.schema";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";

export async function POST(request: Request) {
  let ownerId = MOCK_USER_ID;
  if (!USE_MOCK) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    ownerId = user.id;
  }

  const body = await request.json();
  const result = createGuildApiSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ error: result.error.flatten() }, { status: 422 });
  }

  try {
    const guild = await createGuild(ownerId, result.data);
    if (!guild) {
      return NextResponse.json({ error: "Failed to create guild" }, { status: 500 });
    }
    return NextResponse.json(guild, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create guild";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
