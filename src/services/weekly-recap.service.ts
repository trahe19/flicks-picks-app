/**
 * Monday recap: once a week, save each team's season FlicksPoints, then tell everyone how their
 * week went ("+12.4 this week, 2nd in the guild") and drop a week-in-review into the guild chat.
 * Real guilds only (simulations run on their own calendar). SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getSeasonStandings } from "@/services/matchup.service";
import { guildNames } from "@/services/activity.service";
import { postEvent } from "@/services/chat.service";
import { notify, type NotifyInput } from "@/services/notifications.service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };
const easternDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const weekday = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(d);
const fmt = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

export async function runWeeklyRecap(now: Date = new Date()): Promise<{ guilds: number }> {
  if (weekday(now) !== "Mon") return { guilds: 0 };
  const week = easternDay(now);
  const admin = createAdminClient();
  const { data: guilds } = await admin.from("guilds").select("id, name, season_year, is_simulation, is_active").eq("is_active", true).eq("is_simulation", false);
  let done = 0;
  for (const g of guilds ?? []) {
    try {
      const { data: drafts } = await admin.from("drafts").select("status").eq("guild_id", g.id).order("created_at", { ascending: false }).limit(1);
      if (drafts?.[0]?.status !== "completed") continue;
      const st = await getSeasonStandings(g.id, g.season_year);
      if (!st.standings.length) continue;
      const { data: already } = await db().from("weekly_points").select("critic_id").eq("guild_id", g.id).eq("week_start", week).limit(1);
      if (already?.length) continue;
      const { data: prevRows } = await db().from("weekly_points").select("critic_id, points, week_start").eq("guild_id", g.id).lt("week_start", week).order("week_start", { ascending: false }).limit(st.standings.length * 2);
      const lastWeek = (prevRows ?? [])[0]?.week_start as string | undefined;
      const prev = new Map(((prevRows ?? []) as Array<{ critic_id: string; points: number; week_start: string }>).filter((r) => r.week_start === lastWeek).map((r) => [r.critic_id, Number(r.points)]));
      await db().from("weekly_points").insert(st.standings.map((r) => ({ guild_id: g.id, critic_id: r.critic_id, week_start: week, points: r.points_for })));
      done++;
      if (!lastWeek) continue; // the first snapshot only sets the baseline
      const names = await guildNames(g.id);
      const deltas = st.standings
        .map((r) => ({ id: r.critic_id, gain: r.points_for - (prev.get(r.critic_id) ?? r.points_for) }))
        .sort((a, b) => b.gain - a.gain);
      if (deltas.every((d) => Math.abs(d.gain) < 0.05)) continue; // a quiet week: say nothing
      const rank = new Map(st.standings.map((r, i) => [r.critic_id, i + 1]));
      const line = deltas.map((d) => `${names.get(d.id) ?? "Critic"} ${fmt(d.gain)}`).join(" · ");
      await postEvent(g.id, null, `Week in review: ${line}. Best week: ${names.get(deltas[0].id) ?? "someone"}.`, { alert: false });
      const notes: NotifyInput[] = deltas.map((d) => ({
        userId: d.id,
        kind: "guild_recap",
        title: `${g.name}: your week, ${fmt(d.gain)} FlicksPoints`,
        body: `You're ${ordinal(rank.get(d.id) ?? 0)} of ${st.standings.length}.${deltas[0].id === d.id ? " Best week in the guild." : ""}`,
        href: `/guilds/${g.id}/chat`,
        dedupeKey: `recap:${g.id}:${week}`,
      }));
      await notify(notes, admin);
    } catch (e) {
      console.error("weekly recap failed for", g.id, e);
    }
  }
  return { guilds: done };
}
