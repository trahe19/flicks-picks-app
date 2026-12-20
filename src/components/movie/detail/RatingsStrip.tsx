import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  rt: number | null;
  meta: number | null;
  imdb: number | null;
  /** FlicksPicks players' average, 1–10 */
  site: { avg: number; count: number } | null;
  tmdbId: number | null;
  imdbId?: string | null;
  /** Shown for movies we don't score (TMDB audience score instead of RT/Metacritic). */
  tmdbScore?: number | null;
}

/**
 * Every rating in one row, so it's clear what's what:
 * Rotten Tomatoes + Metacritic = critics points, IMDb = audience points,
 * FlicksPicks = our players (for fun, not fantasy points), Letterboxd = a link out
 * (it has no public data feed we can use).
 */
export function RatingsStrip({ rt, meta, imdb, site, tmdbId, imdbId, tmdbScore }: Props) {
  const tiles = [
    { label: "Rotten Tomatoes", value: rt != null ? `${rt}%` : null, note: "Critics pts", fresh: rt != null && rt >= 60 },
    { label: "Metacritic", value: meta != null ? `${meta}` : null, note: "Critics pts", fresh: meta != null && meta >= 60 },
    {
      label: "IMDb",
      value: imdb != null ? imdb.toFixed(1) : null,
      note: "Audience pts",
      href: imdbId ? `https://www.imdb.com/title/${imdbId}/` : undefined,
      fresh: imdb != null && imdb >= 7,
    },
    { label: "FlicksPicks", value: site ? site.avg.toFixed(1) : null, note: site ? `${site.count} player ratings` : "Be the first", fresh: !!site && site.avg >= 7 },
  ];
  if (tmdbScore != null && rt == null && meta == null) {
    tiles.splice(0, 2, { label: "TMDB", value: tmdbScore.toFixed(1), note: "Audience", fresh: tmdbScore >= 7 });
  }

  return (
    <section className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {tiles.map((t) => {
          const body = (
            <>
              <p className="text-[11px] text-muted-foreground">{t.label}</p>
              <p className={cn("font-[family-name:var(--font-display)] text-2xl font-semibold tabular-nums", !t.value && "text-base text-white/35")}>
                {t.value ?? "Not yet"}
              </p>
              <p className={cn("text-[10px]", t.fresh ? "text-emerald-400" : "text-muted-foreground")}>{t.note}</p>
            </>
          );
          return t.href ? (
            <a key={t.label} href={t.href} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-card p-3 ring-1 ring-white/8 hover:ring-white/20">{body}</a>
          ) : (
            <div key={t.label} className="rounded-xl bg-card p-3 ring-1 ring-white/8">{body}</div>
          );
        })}
        {tmdbId ? (
          <a
            href={`https://letterboxd.com/tmdb/${tmdbId}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col justify-between rounded-xl bg-card p-3 ring-1 ring-white/8 hover:ring-white/20"
          >
            <p className="text-[11px] text-muted-foreground">Letterboxd</p>
            <p className="flex items-center gap-1 text-sm font-semibold">See reviews <ExternalLink className="size-3.5" /></p>
            <p className="text-[10px] text-muted-foreground">Not in scoring</p>
          </a>
        ) : null}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Fantasy points use Rotten Tomatoes + Metacritic (critics) and IMDb (audience). FlicksPicks and Letterboxd ratings are for fun.
      </p>
    </section>
  );
}
