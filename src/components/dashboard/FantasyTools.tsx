import Link from "next/link";
import { Clapperboard, Film, Sprout } from "lucide-react";

const TOOLS = [
  { href: "/mock-draft", icon: Clapperboard, title: "Mock draft", line: "Practice against bots" },
  { href: "/simulate", icon: Film, title: "Season simulator", line: "Replay a past season" },
  { href: "/indie", icon: Sprout, title: "Indie Spotlight", line: "Sleeper picks" },
];

/** Practice and scouting links, set in a quiet row (no boxes). */
export function FantasyTools() {
  return (
    <nav aria-label="Fantasy tools" className="grid gap-x-8 gap-y-2 border-y border-white/8 py-4 sm:grid-cols-3">
      {TOOLS.map(({ href, icon: Icon, title, line }) => (
        <Link key={href} href={href} className="group flex items-center gap-3 py-1">
          <Icon className="size-6 shrink-0 text-primary transition group-hover:rotate-[-8deg]" />
          <span className="min-w-0">
            <span className="block font-[family-name:var(--font-display)] text-lg font-semibold leading-tight transition-colors group-hover:text-primary">{title}</span>
            <span className="block text-sm text-muted-foreground">{line}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
