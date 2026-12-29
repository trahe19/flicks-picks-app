import Image from "next/image";
import { Award, DollarSign, Film, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { MovieWithStats } from "@/types";
import { cn } from "@/lib/utils";

interface RosterCardProps {
  movies: MovieWithStats[];
  talent?: Array<{ person_id: string; name: string; role: "actor" | "director"; profile_url: string | null; movies: string[] }>;
  criticName: string;
  isMine?: boolean;
  seasonPoints?: number;
  action?: React.ReactNode; // e.g. "Trade" on another team's roster
  /** "YYYY-MM-DD" to count releases against (a practice guild's date). */
  today?: string;
}

export function RosterCard({ movies, talent = [], criticName, isMine = false, seasonPoints, action, today: todayIso }: RosterCardProps) {
  // A practice guild passes its own calendar date, so "released" matches the season being replayed.
  const today = todayIso ?? new Date().toISOString().slice(0, 10);
  const released = movies.filter((m) => m.release_date && m.release_date <= today).length;
  return (
    <Card className={cn(isMine && "ring-1 ring-primary/60")}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-sm">
            {criticName === "Your" ? "Your Roster" : `${criticName}'s Roster`}
          </CardTitle>
          <div className="flex items-center gap-2">
            {seasonPoints !== undefined && (
              <span className="text-sm font-bold tabular-nums text-primary">{seasonPoints.toFixed(1)} pts</span>
            )}
            {action}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {movies.length} movies · {released} released · {movies.length - released} upcoming
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {movies.map((movie) => (
          <RosterMovieRow key={movie.id} movie={movie} />
        ))}
        {movies.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">No movies drafted yet</p>
        )}
        {talent.length > 0 && (
          <div className="space-y-1.5 border-t pt-2">
            {talent.map((t) => (
              <div key={t.person_id} className="flex items-center gap-3 rounded-lg p-1.5">
                <div className="relative size-9 shrink-0 overflow-hidden rounded-full bg-muted">
                  {t.profile_url ? (
                    <Image src={t.profile_url} alt={t.name} fill sizes="36px" className="object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {t.name} <span className="text-xs font-normal text-muted-foreground">{t.role === "actor" ? "Actor" : "Director"}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{t.movies.join(" · ") || "No qualifying movies"}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RosterMovieRow({ movie }: { movie: MovieWithStats }) {
  const stats = movie.stats;

  return (
    <div className="flex items-center gap-3 rounded-lg p-2 hover:bg-accent/30 transition-colors">
      <div className="relative size-10 rounded overflow-hidden bg-muted shrink-0">
        {movie.poster_url ? (
          <Image src={movie.poster_url} alt={movie.title} fill className="object-cover" unoptimized={movie.poster_url.includes("mock")} />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground/40"><Film className="size-4" /></div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{movie.title}</p>
        {movie.release_date && (
          <p className="text-xs text-muted-foreground">
            {new Date(`${movie.release_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {stats?.rt_score !== null && stats?.rt_score !== undefined && (
          <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
            <TrendingUp className="size-3 text-primary" />
            {stats.rt_score}%
          </span>
        )}
        {(stats?.award_wins ?? 0) > 0 && (
          <Badge variant="gold" className="text-xs px-1.5 py-0">
            <Award className="size-2.5 mr-0.5" />{stats!.award_wins}
          </Badge>
        )}
        {stats?.box_office_usd !== null && stats?.box_office_usd !== undefined && (
          <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
            <DollarSign className="size-3" />
            {(stats.box_office_usd / 1_000_000).toFixed(0)}M
          </span>
        )}
      </div>
    </div>
  );
}
