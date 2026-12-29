import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

/**
 * A slot in the Lobby for promotions. Today it rotates house promos (guilds, Premium,
 * Box Office Call); later the same slot can carry partner ads. Labeled so it never looks
 * like a friend's post.
 */
const HOUSE = [
  { key: "guild", title: "Draft this season with friends", body: "Start a free guild. Every release date becomes a game day.", href: "/guilds/new", cta: "Start a guild" },
  { key: "premium", title: "Go Premium", body: "More guilds, the season simulator and early features.", href: "/premium", cta: "See Premium" },
  { key: "box", title: "Call this weekend's box office", body: "Closest to the real opening number climbs the board.", href: "/arcade/box-office", cta: "Make a call" },
  { key: "quiz", title: "Today's Movie Quiz", body: "Ten questions, one shot a day. See where you land.", href: "/arcade/quiz", cta: "Play today" },
] as const;

/** Only promos that fit the viewer: no "Go Premium" for Premium members, no "start a guild" for
 * people already in one. */
export function PromoSlot({ index = 0, premium = false, inGuild = false }: { index?: number; premium?: boolean; inGuild?: boolean }) {
  const fits = HOUSE.filter((h) => !(h.key === "premium" && premium) && !(h.key === "guild" && inGuild));
  const p = fits[index % fits.length];
  return (
    <aside className="border-t border-white/8 px-1 pt-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">From FlicksPicks</p>
      <p className="mt-1 font-semibold">{p.title}</p>
      <p className="text-sm text-muted-foreground">{p.body}</p>
      <Link href={p.href} className="mt-3 inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90">
        {p.cta} <ArrowUpRight className="size-3.5" />
      </Link>
    </aside>
  );
}
