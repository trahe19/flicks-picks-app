import Link from "next/link";
import { CalendarRange, Check, Dices, DollarSign, HelpCircle, X } from "lucide-react";
import { quizShort, type CardTile, type QuizStrip } from "@/utils/arcade-visual";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { RatingSocial } from "@/components/ratings/RatingSocial";
import { ago } from "@/components/lobby/PostCard";
import type { ArcadePost } from "@/services/lobby.service";
import type { RatingComment } from "@/services/social.service";

const GAME = {
  quiz_daily: { label: "Movie Quiz", href: "/arcade/quiz", icon: HelpCircle, color: "#ff8a3d" },
  goat_daily: { label: "GOAT Draft", href: "/arcade/goat", icon: Dices, color: "#f5b942" },
  monthly_practice: { label: "Monthly Challenge practice", href: "/arcade/monthly/practice", icon: CalendarRange, color: "#ff4fa3" },
} as const;

/** A shared Arcade result in the Lobby: neon cabinet-style card, reactions underneath. */
export function ArcadeCard({ post, signedIn, defaultOpen, comments }: { post: ArcadePost; signedIn: boolean; defaultOpen?: boolean; comments?: RatingComment[] | null }) {
  const g = GAME[post.game];
  const Icon = g.icon;
  const initials = post.user.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <article className="overflow-hidden rounded-2xl bg-card ring-1 ring-white/8">
      <header className="flex items-center gap-3 px-4 py-3">
        <Link href={`/u/${post.user.id}`}>
          <Avatar className="size-9">
            <AvatarImage src={post.user.avatar_url ?? undefined} className="object-cover" />
            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
          </Avatar>
        </Link>
        <div className="min-w-0 flex-1 text-sm leading-tight">
          <Link href={`/u/${post.user.id}`} className="font-semibold hover:underline">{post.user.name}</Link>
          <p className="truncate text-xs text-muted-foreground">played <Link href={g.href} className="text-foreground hover:underline">{g.label}</Link></p>
        </div>
        <Link href={`/r/${post.id}`} className="text-xs text-muted-foreground hover:text-foreground">{ago(post.at)}</Link>
      </header>
      {post.visual?.goat ? (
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
            {post.detail && <p className="mt-1 text-lg tracking-widest">{post.detail}</p>}
          </div>
        </Link>
      )}
      <div className="px-4 pb-3 pt-2">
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
              <div className={`relative aspect-[2/3] overflow-hidden rounded-sm ring-2 ${t.correct ? "ring-emerald-400" : "ring-rose-500"}`}>
                {t.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image} alt="" loading="lazy" className={`size-full scale-125 object-cover blur-[3px] ${t.correct ? "" : "grayscale"}`} />
                ) : (
                  <span className="flex size-full items-center justify-center bg-white/5">
                    <DollarSign className="size-4 text-white/40" />
                  </span>
                )}
                <span className={`absolute inset-0 flex items-center justify-center ${t.correct ? "bg-emerald-500/25" : "bg-rose-600/35"}`}>
                  {t.correct ? <Check className="size-4 text-white drop-shadow" strokeWidth={3} /> : <X className="size-4 text-white drop-shadow" strokeWidth={3} />}
                </span>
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
