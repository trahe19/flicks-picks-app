import Image from "next/image";
import { Award, Film, Star, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { MovieWithStats } from "@/types";

interface MovieCardProps {
  movie: MovieWithStats;
  selected?: boolean;
  onSelect?: () => void;
  showStats?: boolean;
  className?: string;
}

export function MovieCard({ movie, selected, onSelect, showStats = false, className }: MovieCardProps) {
  const stats = movie.stats;

  return (
    <div
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onClick={onSelect}
      onKeyDown={onSelect ? (e) => e.key === "Enter" && onSelect() : undefined}
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-card transition-all",
        onSelect && "cursor-pointer hover:border-primary/60 hover:shadow-lg hover:shadow-primary/10",
        selected && "border-primary ring-2 ring-primary/30",
        className
      )}
    >
      {/* Poster */}
      <div className="relative aspect-[2/3] w-full bg-muted overflow-hidden">
        {movie.poster_url ? (
          <Image
            src={movie.poster_url}
            alt={`${movie.title} poster`}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 200px"
            className="object-cover transition-transform group-hover:scale-105"
            unoptimized={movie.poster_url.includes("mock")}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Film className="size-8 text-muted-foreground/40" />
          </div>
        )}

        {selected && (
          <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
            <div className="rounded-full bg-primary p-2">
              <Star className="size-5 fill-primary-foreground text-primary-foreground" />
            </div>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3">
        <p className="font-semibold text-sm leading-tight line-clamp-2">{movie.title}</p>
        {movie.release_year && (
          <p className="text-xs text-muted-foreground mt-0.5">{movie.release_year}</p>
        )}

        {/* Genre badges */}
        {movie.genres.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {movie.genres.slice(0, 2).map((g) => (
              <Badge key={g} variant="secondary" className="text-xs px-1.5 py-0">
                {g}
              </Badge>
            ))}
          </div>
        )}

        {/* Stats row */}
        {showStats && stats && (
          <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
            {stats.rt_score !== null && (
              <span className="flex items-center gap-1">
                <TrendingUp className="size-3 text-green-500" />
                {stats.rt_score}%
              </span>
            )}
            {stats.award_wins > 0 && (
              <span className="flex items-center gap-1">
                <Award className="size-3 text-amber-400" />
                {stats.award_wins}W
              </span>
            )}
            {stats.box_office_usd !== null && (
              <span className="font-medium">
                ${(stats.box_office_usd / 1_000_000).toFixed(0)}M
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
