import Link from "next/link";
import type { LucideIcon } from "lucide-react";

/** A compact neon game tile: glowing icon, one-word title, one short line. */
export function NeonTile({ href, icon: Icon, color, title, line, badge }: { href: string; icon: LucideIcon; color: string; title: string; line: string; badge?: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border-2 bg-neutral-950 p-4 transition hover:-translate-y-0.5"
      style={{ borderColor: `${color}99`, boxShadow: `0 0 22px ${color}22`, backgroundImage: `radial-gradient(90% 120% at 0% 50%, ${color}26, transparent 60%)` }}
    >
      <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-black/60 ring-1" style={{ boxShadow: `inset 0 0 12px ${color}33`, borderColor: color }}>
        <Icon className="size-8 transition group-hover:scale-110" style={{ color, filter: `drop-shadow(0 0 8px ${color})` }} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-lg font-black uppercase tracking-wider text-white" style={{ textShadow: `0 0 10px ${color}88` }}>{title}</span>
        <span className="block truncate text-sm text-white/70">{line}</span>
        {badge && <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: `${color}22`, color }}>{badge}</span>}
      </span>
    </Link>
  );
}
