/**
 * Suggestions: things a member hasn't done yet that make FlicksPicks better (phone notifications,
 * top movies, a guild…), most useful first. Each links straight to where you do it. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { listOfTheWeek, weeklyHref } from "@/utils/templates";

export interface Nudge {
  key: string;
  title: string;
  body: string;
  href: string;
  cta: string;
}

// Tables not all in the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };
const has = async (q: PromiseLike<{ count: number | null }>) => ((await q).count ?? 0) > 0;

export async function getNudges(userId: string, today: string): Promise<Nudge[]> {
  const a = db();
  const count = (t: string, col = "user_id") => a.from(t).select("*", { count: "exact", head: true }).eq(col, userId);
  const [rated, guild, push, top, profile, follows, edits, quiz, goat] = await Promise.all([
    has(count("ratings")),
    has(count("guild_critics", "critic_id")),
    has(count("push_subscriptions")),
    has(count("top_four")),
    a.from("profiles").select("avatar_url, theme_track").eq("id", userId).maybeSingle().then((r: { data: { avatar_url: string | null; theme_track: unknown } | null }) => r.data),
    has(count("follows", "follower_id")),
    has(a.from("lobby_posts").select("*", { count: "exact", head: true }).eq("user_id", userId).in("game", ["edit", "clip"])),
    has(a.from("arcade_results").select("*", { count: "exact", head: true }).eq("user_id", userId).eq("game", "quiz_daily").eq("round_key", today)),
    has(a.from("arcade_results").select("*", { count: "exact", head: true }).eq("user_id", userId).eq("game", "goat_daily").eq("round_key", today)),
  ]);
  const songs = Array.isArray(profile?.theme_track) ? (profile!.theme_track as unknown[]).length : profile?.theme_track ? 1 : 0;
  const out: Nudge[] = [];
  if (!rated) out.push({ key: "rate", title: "Rate a movie you've seen", body: "Your ratings build your profile, your rankings and your picks for you.", href: "/top", cta: "Find a movie" });
  if (!guild) out.push({ key: "guild", title: "Join or start a guild", body: "Draft movies with friends and compete all year in a fantasy movie league.", href: "/guilds", cta: "Go to guilds" });
  if (!push) out.push({ key: "push", title: "Get notifications on your phone", body: "Friends' posts, likes, the daily quiz, challenges and guild news on your lock screen.", href: "/profile#notifications", cta: "Turn them on" });
  if (!top) out.push({ key: "top4", title: "Pick your top 4 movies", body: "They show at the top of your profile for everyone who visits.", href: "/profile#top-movies", cta: "Pick them" });
  if (!profile?.avatar_url) out.push({ key: "avatar", title: "Add a profile photo", body: "Friends find you faster with a face on your profile.", href: "/profile#edit-profile", cta: "Add a photo" });
  if (!follows) out.push({ key: "follow", title: "Follow some friends", body: "See their ratings, clips and edits in your Lobby.", href: "/people", cta: "Find people" });
  if (!songs) out.push({ key: "music", title: "Give your profile a soundtrack", body: "Pick songs from any movie to play when people visit your profile.", href: "/profile#music", cta: "Pick songs" });
  if (!edits) out.push({ key: "studio", title: "Make your first edit", body: "Cut movie moments to a song in the Studio, then share it to the Lobby.", href: "/studio", cta: "Open the Studio" });
  const week = listOfTheWeek();
  const answered = await a
    .from("lobby_posts")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("game", "list")
    .ilike("headline", week.title)
    .gte("created_at", week.since)
    .then((r: { count: number | null }) => (r.count ?? 0) > 0)
    .catch(() => true);
  if (!answered) out.push({ key: `week-${week.since.slice(0, 10)}`, title: `List of the week: ${week.title}`, body: "Everyone's posting their take this week. What's yours?", href: weeklyHref(week), cta: "Make yours" });
  if (!quiz) out.push({ key: `quiz-${today}`, title: "Today's Movie Quiz is up", body: "10 questions, 15 seconds each. Keep your streak going.", href: "/arcade/quiz", cta: "Play" });
  if (!goat) out.push({ key: `goat-${today}`, title: "Today's GOAT Draft is waiting", body: "Build the greatest movie team of all time from today's spins.", href: "/arcade/goat", cta: "Draft" });
  return out;
}
