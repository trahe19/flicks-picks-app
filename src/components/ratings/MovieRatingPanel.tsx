import Link from "next/link";
import Image from "next/image";
import { RatingSlider } from "@/components/ratings/RatingSlider";
import { RatingBar } from "@/components/ratings/RatingBar";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";
import type { MovieRatingPanel as Panel } from "@/services/ratings.service";

function Face({ src, name }: { src: string | null; name: string }) {
  return src ? (
    <Image src={src} alt="" width={36} height={36} className="size-9 shrink-0 rounded-full object-cover" unoptimized />
  ) : (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
      {name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
    </span>
  );
}

/** Ratings on a movie page: the FlicksPicks score, yours, the cast & director, and people you follow. */
export function MovieRatingPanel({ movieId, panel, signedIn, distribution }: { movieId: string; panel: Panel; signedIn: boolean; distribution: number[] }) {
  return (
    <section id="rate" className="scroll-mt-24 space-y-6">
      <h2 className="text-xl font-bold">Ratings</h2>
      <RatingBar
        movieId={movieId}
        initial={panel.mine?.score ?? null}
        initialReview={panel.mine?.review ?? null}
        initialWatchedEarlier={panel.mine?.watchedEarlier ?? false}
        distribution={distribution}
        site={panel.site}
        signedIn={signedIn}
        canRate={panel.canRate}
      />

      {panel.credits.length > 0 && panel.canRate && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Rate the performances</p>
          <ul className="divide-y rounded-xl border">
            {panel.credits.map((c) => (
              <li key={`${c.role}:${c.person_id}`} className="flex flex-wrap items-center gap-3 p-3">
                <Face src={c.profile_url} name={c.name} />
                <div className="min-w-0 flex-1">
                  <Link href={`/talent/${c.person_id}`} className="block truncate text-sm font-medium hover:underline">{c.name}</Link>
                  <p className="text-xs text-muted-foreground">
                    {c.role === "director" ? "Director" : c.billing === 0 ? "Lead" : c.billing === 1 ? "Co-lead" : "Supporting"}
                    {c.site && (
                      <>
                        {" · "}
                        <span className={scoreTone(c.site.avg)}>{formatScore(c.site.avg)}</span> from {c.site.count}
                      </>
                    )}
                  </p>
                </div>
                <RatingSlider movieId={movieId} role={c.role} personId={c.person_id} initial={c.mine} signedIn={signedIn} canRate compact />
              </li>
            ))}
          </ul>
        </div>
      )}

      {panel.friends.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">People you follow</p>
          <ul className="space-y-2">
            {panel.friends.map((f, i) => (
              <li key={i} className="flex items-start gap-3 rounded-lg bg-muted/30 p-3">
                <Face src={f.avatar_url} name={f.name} />
                <div className="min-w-0 flex-1 text-sm">
                  <p>
                    <Link href={`/u/${f.user_id}`} className="font-medium hover:underline">{f.name}</Link>
                    <span className="text-muted-foreground">
                      {f.role === "movie" ? " rated it " : ` rated ${f.person_name ?? "a performance"} `}
                    </span>
                    <span className={cn("font-semibold tabular-nums", scoreTone(f.score))}>{formatScore(f.score)}</span>
                  </p>
                  {f.review && <p className="mt-1 text-muted-foreground">&ldquo;{f.review}&rdquo;</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
