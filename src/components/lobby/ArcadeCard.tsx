import Link from "next/link";
import { ArrowDown, ArrowDownUp, Clapperboard, Film, Grid3x3, ListOrdered, CalendarRange, Check, Dices, DollarSign, HelpCircle, Shuffle, Target, Trophy } from "lucide-react";
import { Caption } from "@/components/lobby/Caption";
import { DeletePost } from "@/components/lobby/DeletePost";
import type { RecastData } from "@/services/recast.service";
import { ClipPlayer } from "@/components/clips/ClipPlayer";
import { EditPlayer } from "@/components/studio/EditPlayer";
import { ListView } from "@/components/templates/ListView";
import { templateDef } from "@/utils/templates";
import { sourceLabel } from "@/utils/music-source";
import { quizShort, type CardTile, type QuizStrip } from "@/utils/arcade-visual";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { RatingSocial } from "@/components/ratings/RatingSocial";
import { ago } from "@/components/lobby/PostCard";
import type { ArcadePost } from "@/services/lobby.service";
import type { RatingComment } from "@/services/social.service";

const GAME = {
  quiz_daily: { label: "Movie Quiz", href: "/arcade/quiz", icon: HelpCircle, color: "#f5b942" },
  goat_daily: { label: "GOAT Draft", href: "/arcade/goat", icon: Dices, color: "#f5b942" },
  monthly_practice: { label: "Monthly Challenge practice", href: "/arcade/monthly/practice", icon: CalendarRange, color: "#f5b942" },
  recast: { label: "a recast", href: "/movies", icon: Shuffle, color: "#f5b942" },
  clip: { label: "a clip", href: "/movies", icon: Clapperboard, color: "#f5b942" },
  edit: { label: "the Studio", href: "/studio", icon: Clapperboard, color: "#f5b942" },
  list: { label: "a list", href: "/make", icon: ListOrdered, color: "#f5b942" },
  frames_daily: { label: "Frame by Frame", href: "/arcade/frames", icon: Film, color: "#f5b942" },
  grid_daily: { label: "Movie Grid", href: "/arcade/grid", icon: Grid3x3, color: "#f5b942" },
  hilo_daily: { label: "Higher or Lower", href: "/arcade/higher-lower", icon: ArrowDownUp, color: "#f5b942" },
  box_office: { label: "Box Office Call", href: "/arcade/box-office", icon: Target, color: "#f5b942" },
  oscar_ballot: { label: "the Oscar Ballot", href: "/arcade/oscars", icon: Trophy, color: "#f5b942" },
} as const;

/** A shared Arcade result in the Lobby: neon cabinet-style card, reactions underneath. */
export function ArcadeCard({ post, signedIn, defaultOpen, comments, viewerId }: { post: ArcadePost; signedIn: boolean; defaultOpen?: boolean; comments?: RatingComment[] | null; viewerId?: string | null }) {
  const g = GAME[post.game];
  const Icon = g.icon;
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
          {post.list ? (
            <p className="truncate text-xs text-muted-foreground">
              made a <Link href={`/make?t=${post.list.template}`} className="text-foreground hover:underline">{(templateDef(post.list.template)?.name ?? "list").toLowerCase()}</Link>
            </p>
          ) : post.edit ? (
            <p className="truncate text-xs text-muted-foreground">
              made an edit in <Link href="/studio" className="text-foreground hover:underline">the Studio</Link>
            </p>
          ) : post.clip ? (
            <p className="truncate text-xs text-muted-foreground">
              clipped <Link href={`/movies/${post.clip.movie_id}`} className="text-foreground hover:underline">{post.clip.movie_title}</Link>
            </p>
          ) : post.recast ? (
            <p className="truncate text-xs text-muted-foreground">
              recast <Link href={`/movies/${post.recast.movie_id}`} className="text-foreground hover:underline">{post.recast.movie_title}</Link>
            </p>
          ) : (
            <p className="truncate text-xs text-muted-foreground">played <Link href={g.href} className="text-foreground hover:underline">{g.label}</Link></p>
          )}
        </div>
        <Link href={`/r/${post.id}`} className="text-xs text-muted-foreground hover:text-foreground">{ago(post.at)}</Link>
        {!!viewerId && viewerId === post.user.id && <DeletePost kind="post" id={post.id} afterHref={defaultOpen ? "/lobby" : undefined} />}
      </header>
      {post.list ? (
        <div className="mx-4">
          <ListView data={post.list} />
          <Link href={`/make?t=${post.list.template}`} className="mt-2 inline-flex text-xs font-semibold text-primary hover:underline">
            Make your own {(templateDef(post.list.template)?.name ?? "list").toLowerCase()} →
          </Link>
        </div>
      ) : post.edit ? (
        <div className="mx-4 overflow-hidden rounded-xl ring-1 ring-white/10">
          <EditPlayer edit={post.edit} />
          <div className="bg-neutral-950 px-3 py-2">
            <p className="text-sm font-semibold text-white">{post.edit.title}</p>
            <p className="truncate text-[11px] text-white/55">
              From {[...new Set(post.edit.segments.map((s) => s.movie_title))].join(", ")}
              {post.edit.music && (
                <>
                  {" · ♪ "}
                  <a href={post.edit.music.track.share_url} target="_blank" rel="noopener noreferrer" className="hover:underline">{post.edit.music.track.name}</a> by {post.edit.music.track.artist} ({sourceLabel(post.edit.music.track)})
                </>
              )}
            </p>
          </div>
        </div>
      ) : post.clip ? (
        <div className="mx-4 overflow-hidden rounded-xl ring-1 ring-white/10">
          <ClipPlayer clip={post.clip} />
          {post.clip.track && (
            <p className="bg-neutral-950 px-3 py-1.5 text-[11px] text-white/60">
              ♪ <a href={post.clip.track.share_url} target="_blank" rel="noopener noreferrer" className="hover:underline">{post.clip.track.name}</a> by {post.clip.track.artist} · {sourceLabel(post.clip.track)}
              {post.clip.track.license_url && (
                <>
                  {" "}
                  (<a href={post.clip.track.license_url} target="_blank" rel="noopener noreferrer" className="hover:underline">license</a>)
                </>
              )}
            </p>
          )}
        </div>
      ) : post.recast ? (
        <RecastCard recast={post.recast} />
      ) : post.visual?.goat ? (
        <TeamCard href={g.href} color={g.color} title="GOAT Draft" sub={post.headline} score={post.visual.score} tiles={post.visual.goat} cta="Draft today's spins" />
      ) : post.visual?.lineup ? (
        <TeamCard href={g.href} color={g.color} title="Monthly Challenge practice" sub={post.headline} tiles={post.visual.lineup} cta="Try a practice month" cols={3} />
      ) : post.visual?.quiz ? (
        <QuizCard href={g.href} color={g.color} sub={post.headline} strip={post.visual.quiz} />
      ) : (
        <Link href={g.href} className="mx-4 flex items-center gap-4 rounded-xl border-2 bg-neutral-950 p-5" style={{ borderColor: g.color, boxShadow: `0 0 24px ${g.color}33` }}>
          <Icon className="size-10 shrink-0" style={{ color: g.color, filter: `drop-shadow(0 0 8px ${g.color})` }} />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-xl font-semibold leading-snug text-white">{post.headline}</p>
            {post.detail && (/[a-z]/i.test(post.detail) ? <p className="mt-1 text-sm text-white/65">{post.detail}</p> : <p className="mt-1 text-lg tracking-widest text-primary">{post.detail}</p>)}
          </div>
        </Link>
      )}
      <div className="px-0.5 pb-2 pt-2">
        <Caption kind="post" id={post.id} initial={post.caption} mine={!!viewerId && viewerId === post.user.id} />
        <RatingSocial ratingId={post.id} initial={post.social} signedIn={signedIn} defaultOpen={defaultOpen} initialComments={comments ?? null} />
      </div>
    </article>
  );
}

/** Neon frame shared by the picture cards. */
function Frame({ href, color, children }: { href: string; color: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group mx-4 block overflow-hidden rounded-xl border-2 bg-neutral-950"
      style={{ borderColor: color, boxShadow: `0 0 24px ${color}33`, backgroundImage: `radial-gradient(120% 80% at 50% 0%, ${color}22, transparent 60%)` }}
    >
      {children}
    </Link>
  );
}

/** The drafted team (or practice lineup) as a wall of posters and headshots. */
function TeamCard({ href, color, title, sub, score, tiles, cta, cols = 5 }: { href: string; color: string; title: string; sub: string; score?: number | null; tiles: CardTile[]; cta: string; cols?: number }) {
  return (
    <Frame href={href} color={color}>
      <div className="flex items-end justify-between gap-3 px-4 pb-3 pt-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em]" style={{ color }}>{title}</p>
          <p className="truncate text-sm text-white/70">{sub}</p>
        </div>
        {score != null && (
          <p className="shrink-0 font-mono text-3xl font-black tabular-nums text-white" style={{ textShadow: `0 0 12px ${color}` }}>
            {Math.round(score)}
            <span className="ml-1 text-xs font-bold text-white/60">PTS</span>
          </p>
        )}
      </div>
      <ol className="grid gap-1.5 px-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {tiles.map((t, i) => (
          <li key={i} className="min-w-0">
            <div className="relative aspect-[2/3] overflow-hidden rounded-md bg-white/5 ring-1 ring-white/10">
              {t.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.image} alt={t.title} loading="lazy" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center p-1 text-center text-[10px] font-semibold text-white/70">{t.title}</span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-1 pb-1 pt-4 text-center font-mono text-[9px] font-bold uppercase tracking-wider" style={{ color }}>
                {t.label}
              </span>
            </div>
            <p className="mt-1 truncate text-center text-[10px] text-white/70">{t.title}</p>
          </li>
        ))}
      </ol>
      <p className="px-4 pb-3 pt-2 text-right font-mono text-[11px] font-bold uppercase tracking-widest group-hover:underline" style={{ color }}>{cta} →</p>
    </Frame>
  );
}

/** The day's quiz as a film strip: blurred frames (no spoilers), green or red for each answer. */
function QuizCard({ href, color, sub, strip }: { href: string; color: string; sub: string; strip: QuizStrip }) {
  return (
    <Frame href={href} color={color}>
      <div className="flex items-end justify-between gap-3 px-4 pb-3 pt-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em]" style={{ color }}>Movie Quiz</p>
          <p className="truncate text-sm text-white/70">{sub}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-3xl font-black tabular-nums text-white" style={{ textShadow: `0 0 12px ${color}` }}>
            {strip.score}<span className="text-lg text-white/50">/10</span>
          </p>
          {strip.percentile != null && <p className="text-[11px] font-semibold text-white/70">Beat {strip.percentile}% of players</p>}
        </div>
      </div>
      {/* Film strip */}
      <div className="bg-black py-2">
        <div className="h-2 bg-[repeating-linear-gradient(90deg,transparent_0_6px,rgba(255,255,255,0.35)_6px_12px,transparent_12px_18px)]" />
        <ol className="grid grid-cols-10 gap-1 px-2 py-1.5">
          {strip.tiles.map((t, i) => (
            <li key={i} className="min-w-0">
              <div className={`relative aspect-[2/3] overflow-hidden rounded-sm ring-1 ${t.correct ? "ring-primary" : "ring-white/10"}`}>
                {t.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image} alt="" loading="lazy" className={`size-full scale-125 object-cover blur-[3px] ${t.correct ? "" : "opacity-40 grayscale"}`} />
                ) : (
                  <span className="flex size-full items-center justify-center bg-white/5">
                    <DollarSign className="size-4 text-white/40" />
                  </span>
                )}
                {t.correct && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Check className="size-3.5 text-primary drop-shadow" strokeWidth={2.5} />
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-center text-[8px] font-semibold uppercase tracking-wide text-white/50">{quizShort(t.kind)}</p>
            </li>
          ))}
        </ol>
        <div className="h-2 bg-[repeating-linear-gradient(90deg,transparent_0_6px,rgba(255,255,255,0.35)_6px_12px,transparent_12px_18px)]" />
      </div>
      <p className="px-4 pb-3 pt-2 text-right font-mono text-[11px] font-bold uppercase tracking-widest group-hover:underline" style={{ color }}>Take today&apos;s quiz →</p>
    </Frame>
  );
}

/** A recast: the movie, then each role with the original actor crossed out and the new pick. */
function RecastCard({ recast }: { recast: RecastData }) {
  const art = recast.backdrop_url ?? recast.poster_url;
  return (
    <Link href={`/movies/${recast.movie_id}`} className="group mx-4 block overflow-hidden rounded-xl ring-1 ring-white/10">
      <div className="relative h-28 bg-muted">
        {art && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={art} alt="" className="size-full object-cover" />
        )}
        <span className="absolute inset-0 bg-linear-to-t from-black via-black/50 to-transparent" />
        <span className="absolute bottom-2 left-3 right-3">
          <span className="block text-[11px] font-bold uppercase tracking-[0.2em] text-primary">Recast</span>
          <span className="line-clamp-1 font-[family-name:var(--font-display)] text-2xl font-semibold text-white">{recast.movie_title}</span>
        </span>
      </div>
      <ul className="grid gap-px bg-white/5 sm:grid-cols-2">
        {recast.swaps.map((s, i) => (
          <li key={i} className="flex items-center gap-3 bg-neutral-950 p-3">
            <span className="relative flex shrink-0 flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.from.photo ? <img src={s.from.photo} alt="" className="size-9 rounded-full object-cover opacity-50 grayscale" /> : <span className="size-9 rounded-full bg-white/10" />}
              <ArrowDown className="my-0.5 size-3 text-primary" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.to.photo ? <img src={s.to.photo} alt="" className="size-12 rounded-full object-cover ring-2 ring-primary" /> : <span className="size-12 rounded-full bg-white/10 ring-2 ring-primary" />}
            </span>
            <span className="min-w-0">
              {s.character && <span className="block truncate text-[11px] font-semibold uppercase tracking-wider text-white/50">{s.character}</span>}
              <span className="block truncate text-xs text-white/50 line-through">{s.from.name}</span>
              <span className="block truncate text-base font-semibold text-white">{s.to.name}</span>
            </span>
          </li>
        ))}
      </ul>
    </Link>
  );
}
