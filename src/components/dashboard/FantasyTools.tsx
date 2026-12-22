import Link from "next/link";
import { Clapperboard, Film, Sprout } from "lucide-react";

// Ticket-stub cutouts on both short edges.
const STUB = {
  WebkitMask:
    "radial-gradient(circle at 0 50%, transparent 14px, #000 15px) left / 51% 100% no-repeat, radial-gradient(circle at 100% 50%, transparent 14px, #000 15px) right / 51% 100% no-repeat",
  mask:
    "radial-gradient(circle at 0 50%, transparent 14px, #000 15px) left / 51% 100% no-repeat, radial-gradient(circle at 100% 50%, transparent 14px, #000 15px) right / 51% 100% no-repeat",
} as const;

const TICKETS = [
  { href: "/mock-draft", icon: Clapperboard, title: "Mock draft", line: "Practice vs. bots · get graded", admit: "Admit one", bg: "linear-gradient(135deg, #f5b942, #e08a1e)", ink: "#1a1205" },
  { href: "/simulate", icon: Film, title: "Season simulator", line: "Replay last season · month by month", admit: "Now showing", bg: "linear-gradient(135deg, #e0394b, #8f1d3a)", ink: "#fff" },
  { href: "/indie", icon: Sprout, title: "Indie Spotlight", line: "Small movies · big fantasy value", admit: "Sleepers", bg: "linear-gradient(135deg, #34d399, #0f766e)", ink: "#04231c" },
];

/** Movie-ticket buttons: practice drafting, replay a season, scout the sleepers. */
export function FantasyTools() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {TICKETS.map(({ href, icon: Icon, title, line, admit, bg, ink }) => (
        <Link
          key={href}
          href={href}
          className="group relative flex items-stretch overflow-hidden rounded-xl shadow-lg transition duration-200 hover:-translate-y-0.5 hover:shadow-2xl"
          style={{ ...STUB, background: bg, color: ink }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3 py-5 pl-7 pr-3">
            <Icon className="size-8 shrink-0 transition group-hover:rotate-[-8deg] group-hover:scale-110" />
            <div className="min-w-0">
              <p className="font-[family-name:var(--font-display)] text-xl font-semibold leading-tight lg:text-2xl">{title}</p>
              <p className="text-sm opacity-80">{line}</p>
            </div>
          </div>
          {/* Perforated stub */}
          <div className="flex w-12 shrink-0 items-center justify-center border-l-2 border-dashed pr-3" style={{ borderColor: `${ink}55` }}>
            <span className="rotate-90 whitespace-nowrap font-mono text-[10px] font-bold uppercase tracking-[0.3em] opacity-80">{admit}</span>
          </div>
        </Link>
      ))}
    </div>
  );
}
