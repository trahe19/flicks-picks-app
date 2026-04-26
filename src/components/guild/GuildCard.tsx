import Link from "next/link";
import { Users, Trophy, Calendar } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Guild } from "@/types";

interface GuildCardProps {
  guild: Guild;
  memberCount?: number;
  role?: string;
}

export function GuildCard({ guild, memberCount, role }: GuildCardProps) {
  return (
    <Card className="flex flex-col hover:card-glow transition-all">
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

      <CardFooter>
        <Button asChild size="sm" variant="outline" className="w-full">
          <Link href={`/guilds/${guild.id}`}>View Guild</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
