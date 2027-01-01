import Link from "next/link";
import Image from "next/image";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";
import type { FeedItem } from "@/services/ratings.service";
import { RatingSocial } from "@/components/ratings/RatingSocial";

function ago(iso: string): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

export function RatingFeed({ items }: { items: FeedItem[] }) {
  return (
    <ul className="space-y-2">
      {items.map((f) => (
        <li key={f.id} className="flex items-start gap-3 rounded-lg bg-muted/30 p-3">
          {f.movie.poster_url ? (
            <Image src={f.movie.poster_url} alt="" width={36} height={54} className="h-13.5 w-9 shrink-0 rounded object-cover" unoptimized />
          ) : (
            <span className="h-13.5 w-9 shrink-0 rounded bg-muted" />
          )}
          <div className="min-w-0 flex-1 text-sm">
            <p>
              <Link href={`/u/${f.user_id}`} className="font-medium hover:underline">{f.name}</Link>
              <span className="text-muted-foreground"> rated </span>
              {f.role === "soundtrack" ? <span>the soundtrack of </span> : f.role !== "movie" && <span>{f.person_name} in </span>}
              <Link href={`/movies/${f.movie.id}`} className="font-medium hover:underline">{f.movie.title}</Link>
            </p>
            {f.review && <p className="mt-0.5 line-clamp-4 text-muted-foreground">&ldquo;{f.review}&rdquo;</p>}
            <p className="mt-0.5 text-xs text-muted-foreground">{ago(f.at)} ago</p>
            <RatingSocial ratingId={f.id} initial={f.social} signedIn />
          </div>
          <span className={cn("text-lg font-bold tabular-nums", scoreTone(f.score))}>{formatScore(f.score)}</span>
        </li>
      ))}
    </ul>
  );
}
