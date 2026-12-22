import Link from "next/link";
import { CalendarRange, Dices, HelpCircle } from "lucide-react";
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
      <Link href={g.href} className="mx-4 flex items-center gap-4 rounded-xl border-2 bg-neutral-950 p-5" style={{ borderColor: g.color, boxShadow: `0 0 24px ${g.color}33` }}>
        <Icon className="size-10 shrink-0" style={{ color: g.color, filter: `drop-shadow(0 0 8px ${g.color})` }} />
        <div className="min-w-0">
          <p className="font-[family-name:var(--font-display)] text-xl font-semibold leading-snug text-white">{post.headline}</p>
          {post.detail && <p className="mt-1 text-lg tracking-widest">{post.detail}</p>}
        </div>
      </Link>
      <div className="px-4 pb-3 pt-2">
        <RatingSocial ratingId={post.id} initial={post.social} signedIn={signedIn} defaultOpen={defaultOpen} initialComments={comments ?? null} />
      </div>
    </article>
  );
}
