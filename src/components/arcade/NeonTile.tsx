import Link from "next/link";
import type { LucideIcon } from "lucide-react";

/** A compact game link: gold icon, short title, one line. No box around it; the title turns gold
 * on hover. (`color` is kept for callers but the site uses one accent.) */
export function NeonTile({ href, icon: Icon, title, line, badge }: { href: string; icon: LucideIcon; color?: string; title: string; line: string; badge?: React.ReactNode }) {
  return (
    <Link href={href} className="group flex items-center gap-4 py-2">
      <Icon className="size-7 shrink-0 text-primary transition group-hover:scale-110" />
      <span className="min-w-0 flex-1">
        <span className="block font-[family-name:var(--font-display)] text-lg font-semibold transition-colors group-hover:text-primary">{title}</span>
        <span className="block truncate text-sm text-muted-foreground">{line}</span>
        {badge && <span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{badge}</span>}
      </span>
    </Link>
  );
}
