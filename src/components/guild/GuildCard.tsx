import Link from "next/link";
import { Users, Trophy, Calendar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Guild } from "@/types";

interface GuildCardProps {
  guild: Guild;
  memberCount?: number;
  role?: string;
  record?: { wins: number; losses: number; rank: number; of: number };
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function GuildCard({ guild, memberCount, role, record }: GuildCardProps) {
  return (
    <Link href={`/guilds/${guild.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <Card className="flex h-full flex-col card-lift transition-colors hover:border-primary/50">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base line-clamp-1">{guild.name}</CardTitle>
          {guild.is_simulation ? (
            <Badge variant="secondary" className="shrink-0">Replay</Badge>
          ) : role && (
            <Badge variant={role === "owner" ? "gold" : "secondary"} className="shrink-0 capitalize">
              {role}
            </Badge>
          )}
        </div>
        {guild.description && !guild.is_simulation && (
          <CardDescription className="line-clamp-1 text-xs">{guild.description}</CardDescription>
        )}
      </CardHeader>

      <CardContent className="pb-3 flex-1">
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          {memberCount !== undefined && (
            <span className="flex items-center gap-1">
              <Users className="size-3.5" />
              {memberCount} critics
            </span>
          )}
          <span className="flex items-center gap-1">
            <Calendar className="size-3.5" />
            Season {guild.season_year}
          </span>
          {record && (
            <span className="flex items-center gap-1 text-foreground">
              <Trophy className="size-3.5 text-primary" />
              {record.wins}–{record.losses} · {ordinal(record.rank)} of {record.of}
            </span>
          )}
        </div>
      </CardContent>

    </Card>
    </Link>
  );
}
