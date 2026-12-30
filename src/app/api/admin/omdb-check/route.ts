import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Admins only: is the OMDb key working? One test lookup, reporting what OMDb answered. Never
 * returns the key itself, only its length and whether it has stray spaces. With ?movie=<id>, also
 * runs the real stats refresh for that movie and returns any errors.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const { data: me } = await createAdminClient().from("profiles").select("is_admin").eq("id", user.id).single();
  if (!me?.is_admin) return NextResponse.json({ error: "Admins only" }, { status: 403 });

  const raw = process.env.OMDB_API_KEY ?? "";
  const key = { set: !!raw, length: raw.length, hasSpaces: raw !== raw.trim() || /\s/.test(raw) };
  let test: Record<string, unknown> = {};
  try {
    const res = await fetch(`https://www.omdbapi.com/?apikey=${encodeURIComponent(raw.trim())}&i=tt3896198`, { cache: "no-store" });
    const body = await res.json().catch(() => null);
    test = { http: res.status, response: body?.Response, error: body?.Error ?? null, title: body?.Title ?? null };
  } catch (e) {
    test = { fetchError: String(e) };
  }

  let refresh: unknown = null;
  const movie = new URL(request.url).searchParams.get("movie");
  if (movie && /^[0-9a-f-]{36}$/i.test(movie)) {
    const { refreshMovieStats } = await import("@/services/catalog.service");
    refresh = await refreshMovieStats([movie]).catch((e) => ({ thrown: String(e) }));
  }
  return NextResponse.json({ key, hourlyBudget: process.env.OMDB_HOURLY_BUDGET ?? null, test, refresh });
}
