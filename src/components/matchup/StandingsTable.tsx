import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CupIcon } from "@/components/brand/NavIcons";
import { cn } from "@/lib/utils";
import type { SeasonStandings } from "@/types";
import { ProfileLink } from "@/components/profile/ProfileLink";
import { TeamPeek } from "@/components/matchup/TeamPeek";

interface StandingsTableProps {
  standings: SeasonStandings;
  /** In a guild: tapping a critic opens their team (scores + projections). */
  guildId?: string;
  viewerId?: string | null;
}

export function StandingsTable({ standings, guildId, viewerId }: StandingsTableProps) {
  const showTies = standings.standings.some((r) => (r.ties ?? 0) > 0);
  if (standings.standings.length === 0) {
    return (
      <div className="scoreboard p-6 text-center text-sm text-muted-foreground">
        Standings appear once critics join the guild.
      </div>
    );
  }
  return (
    <div className="scoreboard overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[#f5b942]/20">
            <th className="eyebrow w-8 pb-2 pl-6 pr-3 pt-3 text-left text-[#f5b942]/80">#</th>
            <th className="eyebrow px-4 pb-2 pt-3 text-left text-[#f5b942]/80">Critic</th>
            <th className="eyebrow px-4 pb-2 pt-3 text-center text-[#f5b942]/80">W</th>
            <th className="eyebrow px-4 pb-2 pt-3 text-center text-[#f5b942]/80">L</th>
            {showTies && <th className="eyebrow px-4 pb-2 pt-3 text-center text-[#f5b942]/80">T</th>}
            <th className="eyebrow px-4 pb-2 pt-3 text-right text-[#f5b942]/80">PF</th>
            <th className="eyebrow py-3 pb-2 pl-4 pr-6 text-right text-[#f5b942]/80 sm:pr-8">PA</th>
          </tr>
        </thead>
        <tbody>
          {standings.standings.map((row, i) => {
            const initials = row.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
            const played = standings.standings.some((r) => r.wins + r.losses + (r.ties ?? 0) > 0);
            const isFirst = i === 0 && played;

            return (
              <tr key={row.critic_id} className={cn("border-b border-white/6 last:border-0 transition-colors hover:bg-white/[0.03]", isFirst && "bg-[linear-gradient(90deg,rgba(245,185,66,0.14),transparent_60%)] shadow-[inset_3px_0_0_#f5b942]")}>
                <td className="num w-8 py-3 pl-6 pr-3 text-2xl text-muted-foreground">
                  {isFirst ? <CupIcon filled className="size-5 text-primary" /> : i + 1}
                </td>
                <td className="px-4 py-3">
                  {guildId ? (
                    <TeamPeek guildId={guildId} criticId={row.critic_id} isMe={row.critic_id === viewerId}>
                    <Avatar className="size-8 ring-1 ring-white/15">
                      <AvatarImage src={row.avatar_url ?? undefined} />
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0">
                      <span className="pl-name block truncate font-semibold">{row.team_name?.trim() || row.display_name}</span>
                      {row.team_name?.trim() && <span className="block truncate text-xs text-muted-foreground">{row.display_name}</span>}
                    </span>
                    </TeamPeek>
                  ) : (
                  <ProfileLink id={row.critic_id} className="flex items-center gap-2 hover:no-underline [&:hover_.pl-name]:underline">
                    <Avatar className="size-8 ring-1 ring-white/15">
                      <AvatarImage src={row.avatar_url ?? undefined} />
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0">
                      <span className="pl-name block truncate font-semibold">{row.team_name?.trim() || row.display_name}</span>
                      {row.team_name?.trim() && <span className="block truncate text-xs text-muted-foreground">{row.display_name}</span>}
                    </span>
                  </ProfileLink>
                  )}
                </td>
                <td className={cn("num px-4 py-3 text-center text-xl", row.wins > 0 ? "text-primary" : "text-muted-foreground")}>{row.wins}</td>
                <td className="num px-4 py-3 text-center text-xl text-muted-foreground">{row.losses}</td>
                {showTies && <td className="num px-4 py-3 text-center text-xl text-muted-foreground">{row.ties ?? 0}</td>}
                <td className="num px-4 py-3 text-right text-xl tabular-nums text-[#f7f3ea]">{row.points_for.toFixed(1)}</td>
                <td className="num py-3 pl-4 pr-6 text-right text-xl tabular-nums text-muted-foreground sm:pr-8">{row.points_against.toFixed(1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
