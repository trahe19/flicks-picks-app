import { createAdminClient } from "@/lib/supabase/admin";
import { clockFor } from "@/utils/clock";
import { seasonMonths, isSeasonMonthOver } from "@/utils/season";
import { monthsRemaining } from "@/utils/lineup";
import { buildSchedule, orderForSchedule, FIELD } from "@/utils/schedule";
import { monthColor } from "@/utils/month-colors";
import { cn } from "@/lib/utils";

const SHORT = ["", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/**
 * The season's matchups before the draft, so people can plan around them: who you face each month,
 * and which month you play the Field. It's worked out exactly like the real schedule (by join order),
 * so it only changes if someone joins or leaves before the draft.
 */
export async function SchedulePreview({
  guildId,
  seasonYear,
  simDate,
  isSimulation,
  viewerId,
}: {
  guildId: string;
  seasonYear: number;
  simDate: string | null;
  isSimulation: boolean;
  viewerId: string;
}) {
  const admin = createAdminClient();
  const { data } = await admin.from("guild_critics").select("critic_id, joined_at, team_name, profiles(display_name)").eq("guild_id", guildId);
  type M = { critic_id: string; joined_at: string | null; team_name: string | null; profiles: { display_name: string } | null };
  const members = (data ?? []) as unknown as M[];
  if (members.length < 2) return null;
  const now = clockFor(simDate);
  const months = isSimulation
    ? monthsRemaining(seasonYear, now)
    : seasonMonths()
        .map((m) => m.month)
        .filter((m) => !isSeasonMonthOver(seasonYear, m, now));
  const games = buildSchedule(orderForSchedule(members), months);
  const nameOf = (id: string) => {
    const m = members.find((x) => x.critic_id === id);
    return m?.team_name?.trim() || m?.profiles?.display_name || "Critic";
  };
  const mine = games.filter((g) => g.a === viewerId || g.b === viewerId);
  const odd = members.length % 2 === 1;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="display-title text-2xl">Your schedule</h2>
        <p className="text-xs text-muted-foreground">Locked in when the draft starts. It only changes if someone joins or leaves first.</p>
      </div>
      {mine.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
          {mine.map((g) => {
            const opp = g.a === viewerId ? g.b : g.a;
            const field = opp === FIELD;
            return (
              <div key={g.month} className={cn("ticket flex w-[6.5rem] shrink-0 flex-col overflow-hidden rounded-xl border text-center", field ? "border-primary/60" : "border-white/10")}>
                <span className="num block py-1 text-xl leading-none text-black" style={{ background: monthColor(g.month) }}>
                  {SHORT[g.month]}
                </span>
                <span className="flex flex-1 flex-col items-center justify-center gap-0.5 bg-white/[0.03] px-1.5 py-2">
                  <span className="eyebrow text-[10px] text-muted-foreground">vs</span>
                  <span className={cn("line-clamp-2 text-xs font-semibold leading-tight", field && "text-primary")}>{field ? "The Field" : nameOf(opp)}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
      {odd && (
        <p className="text-xs text-muted-foreground">
          With {members.length} teams, one team a month plays <span className="text-primary">the Field</span>: the guild&apos;s median score that month. Beat it for a win, so those movies still count.
        </p>
      )}
      <details className="rounded-xl border border-white/10 px-4 py-3 text-sm">
        <summary className="cursor-pointer font-semibold">Full guild schedule</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {months.map((month) => (
            <div key={month}>
              <p className="num mb-1 text-lg" style={{ color: monthColor(month) }}>{SHORT[month]}</p>
              <ul className="space-y-0.5 text-xs text-muted-foreground">
                {games
                  .filter((g) => g.month === month)
                  .map((g) => (
                    <li key={`${g.a}-${g.b}`} className={cn((g.a === viewerId || g.b === viewerId) && "text-foreground")}>
                      {nameOf(g.a)} vs {g.b === FIELD ? <span className="text-primary">the Field</span> : nameOf(g.b)}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
