import Link from "next/link";
import { Clapperboard, ListOrdered, Package, Scale, Trophy } from "lucide-react";

/** Post something: every template (and the Studio) one tap away. Used in the Lobby and on your profile. */
export function PostBar() {
  return (
    <div className="flex items-center gap-2 overflow-x-auto rounded-2xl border bg-card/60 p-2 [scrollbar-width:none]">
      <span className="shrink-0 pl-1 text-xs font-semibold text-muted-foreground">Post a</span>
      {[
        { href: "/make?t=tier", label: "Tier list", icon: ListOrdered },
        { href: "/make?t=top10", label: "Top 10", icon: Trophy },
        { href: "/make?t=overunder", label: "Hot take", icon: Scale },
        { href: "/make?t=starter", label: "Starter pack", icon: Package },
        { href: "/studio", label: "Studio edit", icon: Clapperboard },
      ].map((x) => (
        <Link key={x.href} href={x.href} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold hover:border-primary/60 hover:text-primary">
          <x.icon className="size-4" /> {x.label}
        </Link>
      ))}
    </div>
  );
}
