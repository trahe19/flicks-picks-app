import Link from "next/link";
import { Clapperboard, Film } from "lucide-react";

const TOOLS = [
  { href: "/mock-draft", icon: Clapperboard, title: "Mock draft", line: "Practice against bots" },
  { href: "/simulate", icon: Film, title: "Season simulator", line: "Replay a past season" },
];

/** The two practice tools, side by side as lit-up marquee buttons. */
export function FantasyTools() {
  return (
    <nav aria-label="Practice" className="grid grid-cols-2 gap-3">
      {TOOLS.map(({ href, icon: Icon, title, line }) => (
        <Link
          key={href}
          href={href}
          className="group relative flex items-center gap-3 overflow-hidden rounded-2xl border border-[#ff3347]/70 bg-gradient-to-br from-[#ff3347]/20 via-[#1a0a0d] to-[#0c0608] px-3 py-3 shadow-[0_0_0_1px_rgba(255,51,71,0.25),0_0_22px_rgba(255,51,71,0.25)] transition hover:-translate-y-0.5 hover:border-[#ff3347] hover:shadow-[0_0_0_1px_rgba(255,51,71,0.5),0_0_32px_rgba(255,51,71,0.45)] sm:px-5 sm:py-4"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#ff3347] text-white shadow-[0_0_14px_rgba(255,51,71,0.6)] sm:size-12">
            <Icon className="size-5 transition group-hover:rotate-[-8deg] sm:size-6" />
          </span>
          <span className="min-w-0">
            <span className="block font-[family-name:var(--font-display)] text-base font-semibold leading-tight text-white sm:text-xl">{title}</span>
            <span className="block truncate text-xs text-white/65 sm:text-sm">{line}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
