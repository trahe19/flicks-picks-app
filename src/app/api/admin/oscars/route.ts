import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncOscars } from "@/services/oscars-sync.service";

/** Admins only: check (dry run, the default) or run the Oscar sync for a season. /api/admin/oscars?season=2025&apply=1 */
export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const { data: me } = await createAdminClient().from("profiles").select("is_admin").eq("id", user.id).single();
  if (!me?.is_admin) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const url = new URL(req.url);
  const season = Number(url.searchParams.get("season"));
  if (!Number.isInteger(season) || season < 2000 || season > 2100) return NextResponse.json({ error: "season?" }, { status: 400 });
  const result = await syncOscars(season, { dryRun: url.searchParams.get("apply") !== "1" });
  return NextResponse.json(result);
}
