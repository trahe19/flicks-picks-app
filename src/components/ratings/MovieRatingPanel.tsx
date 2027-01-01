import Link from "next/link";
import Image from "next/image";
import { RatingSlider } from "@/components/ratings/RatingSlider";
import { RatingBar } from "@/components/ratings/RatingBar";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";
import type { MovieRatingPanel as Panel } from "@/services/ratings.service";
import type { Soundtrack } from "@/services/soundtrack.service";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { SongList } from "@/components/ratings/SongList";
import { Music } from "lucide-react";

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
export function MovieRatingPanel({
  movieId,
  panel,
  signedIn,
  distribution,
  soundtrack,
  soundtrackAvg,
}: {
  movieId: string;
  panel: Panel;
  signedIn: boolean;
  distribution: number[];
  soundtrack?: Soundtrack | null;
  soundtrackAvg?: { avg: number; count: number } | null;
}) {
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
          <ul className="divide-y divide-white/8 border-y border-white/8">
            {panel.credits.map((c) => (
              <li key={`${c.role}:${c.person_id}`} className="flex flex-wrap items-center gap-3 py-3">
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

      {panel.canRate && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Soundtrack &amp; score</p>
          <div className="flex flex-wrap items-center gap-3 border-y border-white/8 py-3">
            {soundtrack?.artwork_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={soundtrack.artwork_url} alt="" className="size-12 shrink-0 rounded-md object-cover" />
            ) : (
              <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted">
                <Music className="size-5 text-muted-foreground" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{soundtrack?.album_name ?? "The music"}</p>
              <p className="truncate text-xs text-muted-foreground">
                {soundtrack?.track_name ? `Preview: ${soundtrack.track_name}` : "Songs and score"}
                {soundtrackAvg && (
                  <>
                    {" · "}
                    <span className={scoreTone(soundtrackAvg.avg)}>{formatScore(soundtrackAvg.avg)}</span> from {soundtrackAvg.count}
                  </>
                )}
              </p>
            </div>
            {soundtrack?.preview_url && <SoundtrackPlayer src={soundtrack.preview_url} size="sm" />}
            <RatingSlider movieId={movieId} role="soundtrack" initial={panel.soundtrackMine} signedIn={signedIn} canRate compact />
          </div>
          {soundtrack?.album_url && (
            <details className="group">
              <summary className="cursor-pointer list-none text-xs font-medium text-primary hover:underline">
                <span className="group-open:hidden">All songs ▾</span>
                <span className="hidden group-open:inline">Hide songs ▴</span>
              </summary>
              <SongList movieId={movieId} className="mt-2" profileAdd={signedIn} />
            </details>
          )}
          {soundtrack?.album_url && (
            <a href={soundtrack.album_url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-muted-foreground hover:text-foreground">
              Previews from Apple Music ↗
            </a>
          )}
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
                      {f.role === "movie" ? " rated it " : f.role === "soundtrack" ? " rated the soundtrack " : ` rated ${f.person_name ?? "a performance"} `}
                    </span>
                    <span className={cn("font-semibold tabular-nums", scoreTone(f.score))}>{formatScore(f.score)}</span>
                  </p>
                  {f.review && <p className="mt-1 line-clamp-6 text-muted-foreground">&ldquo;{f.review}&rdquo;</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
