import Link from "next/link";
import type { LucideIcon } from "lucide-react";

/** A compact game tile: gold icon, short title, one line. (`color` is kept for callers but the
 * site uses one accent.) */
export function NeonTile({ href, icon: Icon, title, line, badge }: { href: string; icon: LucideIcon; color?: string; title: string; line: string; badge?: React.ReactNode }) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl bg-card p-4 ring-1 ring-white/8 transition hover:-translate-y-0.5 hover:ring-primary/50">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/25">
        <Icon className="size-6 transition group-hover:scale-110" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-[family-name:var(--font-display)] text-lg font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted-foreground">{line}</span>
        {badge && <span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{badge}</span>}
      </span>
    </Link>
  );
}
