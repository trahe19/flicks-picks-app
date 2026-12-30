import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { RatingSocial } from "@/components/ratings/RatingSocial";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { Caption } from "@/components/lobby/Caption";
import { DeletePost } from "@/components/lobby/DeletePost";
import { formatScore, scoreTone, scoreWord } from "@/utils/rating";
import { cn } from "@/lib/utils";
import type { Post } from "@/services/lobby.service";
import type { RatingComment } from "@/services/social.service";

export function ago(iso: string): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** A rating as a social post: who, the movie's art with the score on it, the review, reactions. */
export function PostCard({ post, signedIn, defaultOpen, comments, viewerId, longRead = false }: { post: Post; signedIn: boolean; defaultOpen?: boolean; comments?: RatingComment[] | null; viewerId?: string | null; longRead?: boolean }) {
  const art = post.still ?? post.movie.backdrop_url ?? post.movie.poster_url;
  const initials = post.user.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <article data-post className="border-b border-white/8 pb-2">
      <header className="flex items-center gap-3 px-0.5 py-3">
        <Link href={`/u/${post.user.id}`}>
          <Avatar className="size-9">
            <AvatarImage src={post.user.avatar_url ?? undefined} className="object-cover" />
            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
          </Avatar>
        </Link>
        <div className="min-w-0 flex-1 text-sm leading-tight">
          <Link href={`/u/${post.user.id}`} className="font-semibold hover:underline">{post.user.name}</Link>
          <p className="truncate text-xs text-muted-foreground">
            rated {post.role === "soundtrack" ? <>the soundtrack of </> : post.role !== "movie" && <>{post.person_name} in </>}
            <Link href={`/movies/${post.movie.id}`} className="text-foreground hover:underline">{post.movie.title}</Link>
            {post.movie.year && ` (${post.movie.year})`}
          </p>
        </div>
        <Link href={`/r/${post.id}`} className="text-xs text-muted-foreground hover:text-foreground">{ago(post.at)}</Link>
        {!!viewerId && viewerId === post.user.id && <DeletePost kind="rating" id={post.id} afterHref={defaultOpen ? "/lobby" : undefined} />}
      </header>

      {longRead && (
        // Substack-style: a real review leads with the words, the art follows smaller.
        <div className="px-0.5 pb-3 font-[family-name:var(--font-display)] text-[17px] leading-relaxed [&_p]:text-[17px] [&_p]:leading-relaxed">
          <p className="mb-1 font-sans text-[11px] font-semibold uppercase tracking-wider text-primary">Review</p>
          <Caption kind="rating" id={post.id} initial={post.review} mine={!!viewerId && viewerId === post.user.id} />
        </div>
      )}
      <Link href={`/movies/${post.movie.id}`} className={cn("relative block bg-muted", longRead ? "aspect-[21/9] overflow-hidden rounded-xl" : "aspect-[16/9]")}>
        {art && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={art} alt="" loading="lazy" className="size-full object-cover" />
        )}
        <span className="absolute inset-0 bg-linear-to-t from-black/75 via-black/10 to-transparent" />
        <span className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
          {post.role === "soundtrack" ? (
            <span className="flex min-w-0 items-center gap-3">
              {post.soundtrack?.artwork_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.soundtrack.artwork_url} alt="" className="size-16 shrink-0 rounded-lg object-cover shadow-xl ring-2 ring-white/70" />
              )}
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-primary">Soundtrack &amp; score</span>
                <span className="line-clamp-1 font-[family-name:var(--font-display)] text-xl font-semibold text-white drop-shadow">{post.movie.title}</span>
                {post.soundtrack?.preview_url && (
                  <SoundtrackPlayer pauseOffscreen src={post.soundtrack.preview_url} size="sm" label={post.soundtrack.track_name ?? undefined} className="mt-1 max-w-full" />
                )}
              </span>
            </span>
          ) : post.role !== "movie" && post.person_name ? (
            <span className="flex min-w-0 items-center gap-3">
              {post.person_photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.person_photo} alt="" className="size-14 shrink-0 rounded-full object-cover ring-2 ring-white/80" />
              )}
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-primary">{post.role === "director" ? "Directing" : "Performance"}</span>
                <span className="line-clamp-1 font-[family-name:var(--font-display)] text-xl font-semibold text-white drop-shadow">{post.person_name}</span>
                <span className="block truncate text-xs text-white/75">{post.movie.title}</span>
              </span>
            </span>
          ) : (
            <span className="line-clamp-1 font-[family-name:var(--font-display)] text-xl font-semibold text-white drop-shadow">{post.movie.title}</span>
          )}
          <span className="shrink-0 rounded-xl bg-black/60 px-3 py-1.5 text-center backdrop-blur">
            <span className={cn("block text-2xl font-black leading-none tabular-nums", scoreTone(post.score))}>{formatScore(post.score)}</span>
            <span className="text-[10px] text-white/70">{scoreWord(post.score)}</span>
          </span>
        </span>
      </Link>

      <div className="px-0.5 pb-2 pt-2">
        {!longRead && <Caption kind="rating" id={post.id} initial={post.review} mine={!!viewerId && viewerId === post.user.id} />}
        <RatingSocial ratingId={post.id} initial={post.social} signedIn={signedIn} defaultOpen={defaultOpen} initialComments={comments ?? null} />
      </div>
    </article>
  );
}
