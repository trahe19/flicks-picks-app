import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  // Only allow same-site relative paths (blocks open redirects like //evil.com)
  const rawNext = url.searchParams.get("next") ?? "/dashboard";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\") ? rawNext : "/dashboard";
  const origin = url.origin;

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      const { user } = data;
      // Upsert profile on every login — guards against users who authenticated
      // before the on_auth_user_created trigger was applied to the database.
      // Without generated Supabase types the table infers as never; cast to bypass.
      await (supabase.from("profiles") as unknown as {
        upsert: (row: Record<string, unknown>, opts: Record<string, unknown>) => Promise<void>;
      }).upsert(
        {
          id: user.id,
          display_name:
            user.user_metadata?.full_name ??
            user.user_metadata?.name ??
            user.email?.split("@")[0] ??
            "Critic",
          // No Google picture: everyone starts with a movie-themed default until they upload a photo.
        },
        { onConflict: "id", ignoreDuplicates: true }
      );
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
