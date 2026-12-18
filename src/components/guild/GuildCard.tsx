import Link from "next/link";
import { Users, Trophy, Calendar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Guild } from "@/types";

interface GuildCardProps {
  guild: Guild;
  memberCount?: number;
  role?: string;
}

export function GuildCard({ guild, memberCount, role }: GuildCardProps) {
  return (
    <Link href={`/guilds/${guild.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <Card className="flex h-full flex-col card-lift transition-colors hover:border-primary/50">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base line-clamp-1">{guild.name}</CardTitle>
          {role && (
            <Badge variant={role === "owner" ? "gold" : "secondary"} className="shrink-0 capitalize">
              {role}
            </Badge>
          )}
        </div>
        {guild.description && (
          <CardDescription className="line-clamp-2 text-xs">{guild.description}</CardDescription>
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
          <span className="flex items-center gap-1 capitalize">
            <Trophy className="size-3.5" />
            {guild.draft_format}
          </span>
        </div>
      </CardContent>

    </Card>
    </Link>
  );
}
