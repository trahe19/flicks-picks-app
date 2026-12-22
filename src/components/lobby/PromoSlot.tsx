import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

/**
 * A slot in the Lobby for promotions. Today it rotates house promos (Arcade, guilds,
 * Premium); later the same slot can carry partner ads. Labeled so it never looks
 * like a friend's post.
 */
const HOUSE = [
  { title: "Today's GOAT Draft is live", body: "10 spins, all-time movies. Keep your streak going.", href: "/arcade/goat", cta: "Play" },
  { title: "Draft this season with friends", body: "Start a free guild. Every release date becomes a game day.", href: "/guilds/new", cta: "Start a guild" },
  { title: "Go Premium", body: "More guilds, the season simulator and early features.", href: "/premium", cta: "See Premium" },
  { title: "Call this weekend's box office", body: "Closest to the real opening number climbs the board.", href: "/arcade/box-office", cta: "Make a call" },
];

export function PromoSlot({ index = 0 }: { index?: number }) {
  const p = HOUSE[index % HOUSE.length];
  return (
    <aside className="rounded-2xl bg-primary/10 p-4 ring-1 ring-primary/30">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">From FlicksPicks</p>
      <p className="mt-1 font-semibold">{p.title}</p>
      <p className="text-sm text-muted-foreground">{p.body}</p>
      <Link href={p.href} className="mt-3 inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90">
        {p.cta} <ArrowUpRight className="size-3.5" />
      </Link>
    </aside>
  );
}
