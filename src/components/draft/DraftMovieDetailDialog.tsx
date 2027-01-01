"use client";

import { useEffect, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Building2,
  Calendar,
  Clapperboard,
  Clock,
  ExternalLink,
  Film,
  Loader2,
  User,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { genreColor } from "@/utils/draft-format.utils";
import type { DraftMovieInfo, MovieWithStats } from "@/types/movie";

interface DraftMovieDetailDialogProps {
  movie: MovieWithStats | null;
  onClose: () => void;
  /** Position in the available pool by anticipation (1 = most anticipated). */
  poolRank: number | null;
  isDrafted: boolean;
  isQueued: boolean;
  canDraft: boolean;
  onToggleQueue: (movieId: string) => void;
  onDraft: (movie: MovieWithStats) => void;
  loadInfo: (movieId: string) => Promise<DraftMovieInfo | null>;
  asOf?: string;
}

/** Only YouTube embeds are allowed into the iframe. */
function safeEmbedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    if (!u.pathname.startsWith("/embed/")) return null;
    return `https://www.youtube-nocookie.com${u.pathname}`;
  } catch {
    return null;
  }
}

function formatDate(iso: string | null) {
  if (!iso) return "TBA";
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatRuntime(minutes: number | null) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  return h ? `${h}h ${minutes % 60}m` : `${minutes}m`;
}

/**
 * Scouting card: everything you'd want to know before spending a pick on a movie.
 * Basic info comes from the movie row already on the page; trailer, cast, director
 * and studio are loaded from TMDB when the card opens.
 */
export function DraftMovieDetailDialog({
  movie,
  onClose,
  poolRank,
  isDrafted,
  isQueued,
  canDraft,
  onToggleQueue,
  onDraft,
  loadInfo,
  asOf,
}: DraftMovieDetailDialogProps) {
  const asOfQ = asOf ? `?asOf=${asOf}` : "";
  // Results are keyed by movie id, so a stale response for another movie is never shown.
  const [loaded, setLoaded] = useState<{ id: string; info: DraftMovieInfo | null } | null>(null);
  const movieId = movie?.id ?? null;

  useEffect(() => {
    // Actors and directors have no trailer or cast to load: their card lists their movies instead.
    if (!movieId || movieId.includes(":")) return;
    let cancelled = false;
    loadInfo(movieId)
      .then((info) => {
        if (!cancelled) setLoaded({ id: movieId, info });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ id: movieId, info: null });
      });
    return () => {
      cancelled = true;
    };
  }, [movieId, loadInfo]);

  if (!movie) return null;

  const kind: "movie" | "actor" | "director" = movie.id.startsWith("actor:") ? "actor" : movie.id.startsWith("director:") ? "director" : "movie";
  const isTalent = kind !== "movie";
  // Their scoring movies this season: from the pool entry, or (for a drafted pick) from its summary line.
  const talentMovies: Array<{ id?: string; title: string; date: string | null; role: string }> = isTalent
    ? ((movie as MovieWithStats & { talent?: { movies: Array<{ movie_id: string; title: string; release_date: string | null; billing: number }> } }).talent?.movies.map((m) => ({
        id: m.movie_id,
        title: m.title,
        date: m.release_date,
        role: kind === "director" ? "Director" : m.billing === 0 ? "Lead" : m.billing === 1 ? "Co-lead" : "Supporting",
      })) ??
      (movie.overview ?? "").split(" · ").filter(Boolean).map((s) => {
        const x = s.match(/^(.*) \(([^)]+)\)$/);
        return { title: x ? x[1] : s, date: null, role: x ? x[2] : "" };
      }))
    : [];
  const personId = isTalent ? movie.id.split(":")[1] : null;

  const isLoading = !isTalent && loaded?.id !== movie.id;
  const info = isLoading || !loaded ? null : loaded.info;
  const trailer = safeEmbedUrl(info?.trailerUrl ?? movie.trailer_url);
  const studios = info?.studios?.length ? info.studios : movie.studio ? [movie.studio] : [];
  const runtime = formatRuntime(movie.runtime_minutes);
  const stats = movie.stats;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto p-0">
        {/* ── Header: backdrop + poster + key facts ─────────────────── */}
        <div className="relative">
          {movie.backdrop_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={movie.backdrop_url.replace("/t/p/w500/", "/t/p/w780/")}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-30"
            />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-background via-background/85 to-background/40" />

          <div className="relative flex gap-5 p-5 sm:p-6">
            <div className="w-28 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-white/5 sm:w-36">
              {movie.poster_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={movie.poster_url} alt={`${movie.title} poster`} className="aspect-2/3 w-full object-cover" />
              ) : (
                <div className="flex aspect-2/3 items-center justify-center">
                  <Film className="size-8 opacity-30" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              {(movie.projected != null || poolRank) && (
                <p className="flex items-baseline gap-2">
                  {movie.projected != null && (
                    <>
                      <span className="num text-3xl text-primary">{movie.projected.toFixed(1)}</span>
                      <span className="eyebrow text-muted-foreground">proj. FlicksPoints</span>
                    </>
                  )}
                  {poolRank && <span className="eyebrow ml-auto text-muted-foreground">#{poolRank} available</span>}
                </p>
              )}
              <DialogTitle className="text-xl font-bold leading-tight sm:text-2xl">{movie.title}</DialogTitle>
              <DialogDescription asChild>
                {isTalent ? (
                  <p className="text-sm text-muted-foreground">
                    {kind === "actor" ? "Actor" : "Director"} · {talentMovies.length} {talentMovies.length === 1 ? "movie" : "movies"} this season
                  </p>
                ) : (
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="flex items-center gap-1"><Calendar className="size-3.5" /> {formatDate(movie.release_date)}</span>
                    {runtime && <span className="flex items-center gap-1"><Clock className="size-3.5" /> {runtime}</span>}
                  </p>
                  {studios.length > 0 && (
                    <p className="flex items-center gap-1"><Building2 className="size-3.5 shrink-0" /> {studios.join(", ")}</p>
                  )}
                  {info?.directors?.length ? (
                    <p className="flex items-center gap-1"><Clapperboard className="size-3.5 shrink-0" /> Directed by {info.directors.join(" & ")}</p>
                  ) : null}
                </div>
                )}
              </DialogDescription>
              {!isTalent && movie.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {movie.genres.slice(0, 4).map((g) => (
                    <span key={g} className={cn("rounded-full border px-2 py-0.5 text-[10px]", genreColor(g))}>{g}</span>
                  ))}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                {!isDrafted && canDraft && (
                  <button
                    onClick={() => onDraft(movie)}
                    className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground"
                  >
                    Draft this {kind}
                  </button>
                )}
                {!isDrafted && (
                  <button
                    onClick={() => onToggleQueue(movie.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
                      isQueued ? "border-primary/50 bg-primary/12 text-primary" : "border-white/15 hover:bg-white/8"
                    )}
                  >
                    {isQueued ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
                    {isQueued ? "Queued" : "Add to queue"}
                  </button>
                )}
                {isDrafted && (
                  <span className="rounded-md bg-white/8 px-3 py-1.5 text-xs text-muted-foreground">Already drafted</span>
                )}
                <a
                  href={isTalent ? `/talent/${personId}` : `/movies/${movie.id}${asOfQ}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Full page <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* ── Body ──────────────────────────────────────────────────── */}
        <div className="grid gap-6 px-5 pb-6 sm:grid-cols-[1fr_200px] sm:px-6">
          <div className="min-w-0 space-y-5">
            {isTalent ? (
              <section>
                <h3 className="eyebrow mb-2 text-muted-foreground">Their movies this season</h3>
                {talentMovies.length ? (
                  <ul className="divide-y divide-white/8 rounded-lg border border-white/10">
                    {talentMovies.map((m) => (
                      <li key={`${m.id ?? m.title}`} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                        <span className="num w-14 shrink-0 text-base text-muted-foreground">
                          {m.date ? new Date(`${m.date.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "TBA"}
                        </span>
                        {m.id ? (
                          <a href={`/movies/${m.id}${asOfQ}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-semibold hover:text-primary">{m.title}</a>
                        ) : (
                          <span className="min-w-0 flex-1 truncate font-semibold">{m.title}</span>
                        )}
                        {m.role && <span className="eyebrow shrink-0 text-[11px] text-primary">{m.role}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No scoring movies found this season.</p>
                )}
              </section>
            ) : isLoading ? (
              <div className="flex aspect-video items-center justify-center rounded-lg border border-white/10 bg-black/40">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : trailer ? (
              <div className="relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-black">
                <iframe
                  src={trailer}
                  title={`${movie.title} trailer`}
                  className="absolute inset-0 size-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <p className="rounded-lg border border-white/10 px-3 py-6 text-center text-xs text-muted-foreground">
                No trailer yet
              </p>
            )}

            {!isTalent && movie.overview && (
              <section>
                <h3 className="mb-1.5 text-sm font-bold">Summary</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{movie.overview}</p>
              </section>
            )}

            {info?.cast?.length ? (
              <section>
                <h3 className="mb-2 text-sm font-bold">Cast</h3>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {info.cast.map((c) => (
                    <li key={`${c.name}-${c.character}`} className="flex items-center gap-2">
                      <div className="relative size-9 shrink-0 overflow-hidden rounded-full border border-white/10 bg-white/5">
                        {c.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.photoUrl} alt={c.name} className="size-full object-cover" />
                        ) : (
                          <User className="absolute inset-0 m-auto size-4 text-white/40" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{c.name}</p>
                        <p className="truncate text-[10px] text-muted-foreground">{c.character}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          {/* Fantasy-relevant numbers */}
          <aside className={cn("h-fit space-y-2 rounded-lg border border-white/10 bg-white/[0.03] p-4 text-xs", isTalent && "hidden")}>
            <h3 className="mb-1 text-sm font-bold">Fantasy stats</h3>
            {[
              ["Box office", stats?.box_office_usd ? `$${Math.round(stats.box_office_usd / 1_000_000)}M` : null],
              ["Rotten Tomatoes", stats?.rt_score != null ? `${stats.rt_score}%` : null],
              ["Metacritic", stats?.meta_score != null ? String(stats.meta_score) : null],
              ["IMDb", stats?.imdb_rating != null ? `${stats.imdb_rating}/10` : null],
              ["Award wins", stats?.award_wins ? String(stats.award_wins) : null],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{label}</span>
                <span className={value ? "font-semibold" : "text-white/35"}>{value ?? "—"}</span>
              </div>
            ))}
            <p className="pt-1 text-[10px] leading-snug text-white/40">
              Scores on box office, profit, reviews and awards.
            </p>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
