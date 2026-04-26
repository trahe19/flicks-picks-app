import Image from "next/image";
import { Award, TrendingUp, DollarSign } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { MovieWithStats } from "@/types";

interface RosterCardProps {
  movies: MovieWithStats[];
  criticName: string;
}

export function RosterCard({ movies, criticName }: RosterCardProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">{criticName}&apos;s Roster</CardTitle>
        <p className="text-xs text-muted-foreground">{movies.length} movies</p>
      </CardHeader>
      <CardContent className="space-y-2">
        {movies.map((movie) => (
          <RosterMovieRow key={movie.id} movie={movie} />
        ))}
        {movies.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">No movies drafted yet</p>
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
          <div className="flex h-full items-center justify-center text-base">🎬</div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{movie.title}</p>
        {movie.release_date && (
          <p className="text-xs text-muted-foreground">{movie.release_date.slice(0, 7)}</p>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {stats?.rt_score !== null && stats?.rt_score !== undefined && (
          <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
            <TrendingUp className="size-3 text-green-500" />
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
