import Link from "next/link";
import { Film, Newspaper, UserRound, ListOrdered, Link2, MessageSquareQuote, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DmAttachment } from "@/services/dm.service";

const ICON = { movie: Film, post: MessageSquareQuote, article: Newspaper, profile: UserRound, talent: Star, list: ListOrdered, link: Link2 };
const LABEL = { movie: "Movie", post: "Post", article: "Article", profile: "Profile", talent: "Talent", list: "List", link: "Link" };

/** Something sent in a chat (a movie, a post, an article…), as a tappable card. */
export function DmAttachmentCard({ a, mine }: { a: DmAttachment; mine?: boolean }) {
  const Icon = ICON[a.kind] ?? Link2;
  const round = a.kind === "profile" || a.kind === "talent";
  const inner = (
    <>
      {a.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.image} alt="" className={cn("shrink-0 object-cover", round ? "size-12 rounded-full" : a.kind === "movie" || a.kind === "post" ? "h-16 w-11 rounded-md" : "size-14 rounded-md")} />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-white/8">
          <Icon className="size-5 text-muted-foreground" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="eyebrow block text-[11px] text-primary">{LABEL[a.kind] ?? "Link"}</span>
        <span className="line-clamp-2 block text-sm font-semibold leading-snug">{a.title}</span>
        {a.subtitle && <span className="line-clamp-2 block text-xs text-muted-foreground">{a.subtitle}</span>}
      </span>
    </>
  );
  const cls = cn("flex w-64 max-w-full items-center gap-3 rounded-xl border p-2.5 transition hover:border-primary/60", mine ? "border-primary/30 bg-primary/10" : "border-white/10 bg-white/[0.04]");
  return a.path.startsWith("/") ? (
    <Link href={a.path} className={cls}>{inner}</Link>
  ) : (
    <a href={a.path} target="_blank" rel="noopener noreferrer nofollow" className={cls}>{inner}</a>
  );
}
