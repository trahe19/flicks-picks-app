/** Saving template posts (tier lists etc.) to the Lobby. SERVER-ONLY. */
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { templateDef, type ListPostData } from "@/utils/templates";

const clean = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");

export async function shareList(userId: string, input: ListPostData, caption: string): Promise<string> {
  const def = templateDef(input?.template);
  if (!def) throw new Error("Pick a template.");
  const rows = def.rows.map((r, i) => {
    const movies = (Array.isArray(input.rows?.[i]?.movies) ? input.rows[i].movies : [])
      .filter((m) => m && /^[0-9a-f-]{36}$/.test(String(m.id)))
      .slice(0, def.perRow);
    return { label: r.label, ids: movies.map((m) => String(m.id)) };
  });
  const allIds = [...new Set(rows.flatMap((r) => r.ids))];
  if (!allIds.length) throw new Error("Add at least one movie.");
  // Movie details come from our catalog, not from what the browser sent.
  const { data: movies } = await createAdminClient().from("movies").select("id, title, release_date, poster_url").in("id", allIds);
  const byId = new Map((movies ?? []).map((m) => [m.id as string, m]));
  const data: ListPostData = {
    template: def.kind,
    title: clean(input.title, 80) || def.name,
    rows: rows.map((r) => ({
      label: r.label,
      movies: r.ids
        .map((id) => byId.get(id))
        .filter((m): m is NonNullable<typeof m> => !!m)
        .map((m) => ({ id: m.id as string, title: m.title as string, year: (m.release_date as string | null)?.slice(0, 4) ?? null, poster: (m.poster_url as string | null) ?? null })),
    })),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as unknown as { from: (t: string) => any };
  const { data: row, error } = await db
    .from("lobby_posts")
    .insert({ user_id: userId, game: "list", round_key: `list:${randomUUID().slice(0, 12)}`, headline: data.title, caption: clean(caption, 500) || null, data })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return row.id as string;
}

/** How many people have answered this week's list prompt, and a few of their faces. */
export async function weeklyAnswers(title: string, since: string): Promise<{ count: number; avatars: Array<string | null> }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as unknown as { from: (t: string) => any };
  const { data } = await db
    .from("lobby_posts")
    .select("user_id, profiles!lobby_posts_user_id_fkey(avatar_url)")
    .eq("game", "list")
    .ilike("headline", title)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(2000);
  // People, not posts: someone who made two counts once.
  type R = { user_id: string; profiles: { avatar_url: string | null } | null };
  const byPerson = new Map<string, string | null>();
  for (const r of (data ?? []) as R[]) if (!byPerson.has(r.user_id)) byPerson.set(r.user_id, r.profiles?.avatar_url ?? null);
  return { count: byPerson.size, avatars: [...byPerson.values()].slice(0, 5) };
}
