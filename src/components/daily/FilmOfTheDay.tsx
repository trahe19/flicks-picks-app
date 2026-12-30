import Image from "next/image";
import Link from "next/link";
import { Film, Star } from "lucide-react";
import { WatchlistButton } from "@/components/ratings/WatchlistButton";
import { GoneIn } from "@/components/daily/GoneIn";
import { filmOfDayActivity, getFilmOfDay } from "@/services/film-of-day.service";
import { getVisitStreak } from "@/services/visit-streak.service";
import { streakTitle } from "@/utils/visit-streak";

/**
 * Film of the Day: one movie for everyone, gone at midnight Eastern. Rate it, save it, see who
 * else did today. Also shows your cinematic streak (days in a row you've opened the app).
 */
export async function FilmOfTheDay({ userId, compact = false }: { userId: string | null; compact?: boolean }) {
  const film = await getFilmOfDay();
  if (!film) return null;
  const [act, streak] = await Promise.all([filmOfDayActivity(film.movieId, userId), userId ? getVisitStreak(userId) : Promise.resolve(null)]);
  const title = streak ? streakTitle(streak.current) : null;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-black" aria-label="Film of the Day">
      <Image src={film.backdrop} alt="" fill priority sizes="(max-width: 768px) 100vw, 900px" className="object-cover opacity-55" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/10" />
      <div className={compact ? "relative space-y-3 p-4 pt-24 sm:p-5 sm:pt-28" : "relative space-y-3 p-5 pt-32 sm:p-6 sm:pt-40"}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.2em]">
          <span className="text-primary">Film of the Day</span>
          <span className="text-white/60"><GoneIn /></span>
        </div>
        <div>
          <Link href={`/movies/${film.movieId}`} className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight text-white hover:text-primary sm:text-4xl">
            {film.title}
          </Link>
          <p className="mt-1 text-sm text-white/70">
            {film.year} · {film.director} · {film.lead}
            {film.runtime ? ` · ${Math.floor(film.runtime / 60)}h ${film.runtime % 60}m` : ""}
          </p>
        </div>
        {film.tagline && !compact && <p className="max-w-xl text-sm italic text-white/80">{film.tagline}</p>}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link
            href={`/movies/${film.movieId}#rate`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            <Star className="size-4" /> {act.mine !== null ? `You gave it ${Number(act.mine).toFixed(1)}` : "Rate it"}
          </Link>
          <WatchlistButton movieId={film.movieId} initial={act.onWatchlist} initialWatched={act.watched} rated={act.mine !== null} signedIn={!!userId} />
          <span className="text-xs text-white/60">
            {act.ratedToday ? `${act.ratedToday} rated it today` : "Be the first to rate it today"}
          </span>
        </div>
        {streak && (
          <p className="flex items-center gap-1.5 border-t border-white/10 pt-3 text-xs text-white/70">
            <Film className="size-3.5 text-primary" />
            <span className="font-semibold text-white">{streak.current}-day streak</span>
            {title && <span>· {title}</span>}
            {streak.best > streak.current && <span>· Best {streak.best}</span>}
          </p>
        )}
      </div>
    </section>
  );
}
