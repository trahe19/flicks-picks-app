import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SeasonStandings } from "@/types";
import { ProfileLink } from "@/components/profile/ProfileLink";

interface StandingsTableProps {
  standings: SeasonStandings;
}

export function StandingsTable({ standings }: StandingsTableProps) {
  const showTies = standings.standings.some((r) => (r.ties ?? 0) > 0);
  if (standings.standings.length === 0) {
    return (
      <div className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
        Standings appear once critics join the guild.
      </div>
    );
  }
  return (
    <div className="overflow-hidden border-y border-white/8">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/8">
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground w-8">#</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Critic</th>
            <th className="px-4 py-2.5 text-center text-xs font-medium text-muted-foreground">W</th>
            <th className="px-4 py-2.5 text-center text-xs font-medium text-muted-foreground">L</th>
            {showTies && <th className="px-4 py-2.5 text-center text-xs font-medium text-muted-foreground">T</th>}
            <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">PF</th>
            <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">PA</th>
          </tr>
        </thead>
        <tbody>
          {standings.standings.map((row, i) => {
            const initials = row.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
            const played = standings.standings.some((r) => r.wins + r.losses + (r.ties ?? 0) > 0);
            const isFirst = i === 0 && played;

            return (
              <tr key={row.critic_id} className={cn("border-b border-white/8 last:border-0 transition-colors hover:bg-accent/30", isFirst && "bg-primary/5")}>
                <td className="px-4 py-3 text-muted-foreground">
                  {isFirst ? <Trophy className="size-3.5 text-primary" /> : i + 1}
                </td>
                <td className="px-4 py-3">
                  <ProfileLink id={row.critic_id} className="flex items-center gap-2 hover:no-underline [&:hover_.pl-name]:underline">
                    <Avatar className="size-6">
                      <AvatarImage src={row.avatar_url ?? undefined} />
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0">
                      <span className="pl-name block truncate font-medium">{row.team_name?.trim() || row.display_name}</span>
                      {row.team_name?.trim() && <span className="block truncate text-xs text-muted-foreground">{row.display_name}</span>}
                    </span>
                  </ProfileLink>
                </td>
                <td className={cn("px-4 py-3 text-center font-semibold", row.wins > 0 ? "text-green-500" : "text-muted-foreground")}>{row.wins}</td>
                <td className="px-4 py-3 text-center text-muted-foreground">{row.losses}</td>
                {showTies && <td className="px-4 py-3 text-center text-muted-foreground">{row.ties ?? 0}</td>}
                <td className="px-4 py-3 text-right tabular-nums">{row.points_for.toFixed(1)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{row.points_against.toFixed(1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
