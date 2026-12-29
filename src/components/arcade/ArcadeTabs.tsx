import Link from "next/link";
import { cn } from "@/lib/utils";

export type ArcadeTab = "all" | "goat" | "quiz" | "frames" | "grid" | "hilo" | "monthly" | "boxoffice" | "oscars";

const TABS: Array<{ key: ArcadeTab; href: string; label: string; short: string }> = [
  { key: "all", href: "/arcade", label: "All games", short: "All" },
  { key: "goat", href: "/arcade/goat", label: "GOAT Draft", short: "GOAT" },
  { key: "quiz", href: "/arcade/quiz", label: "Movie Quiz", short: "Quiz" },
  { key: "frames", href: "/arcade/frames", label: "Frame by Frame", short: "Frames" },
  { key: "grid", href: "/arcade/grid", label: "Movie Grid", short: "Grid" },
  { key: "hilo", href: "/arcade/higher-lower", label: "Higher or Lower", short: "Hi-Lo" },
  { key: "monthly", href: "/arcade/monthly", label: "Monthly Challenge", short: "Monthly" },
  { key: "boxoffice", href: "/arcade/box-office", label: "Box Office Call", short: "Box Office" },
  { key: "oscars", href: "/arcade/oscars", label: "Oscar Ballot", short: "Oscars" },
];

/** One row to jump between every Arcade game. */
export function ArcadeTabs({ active }: { active: ArcadeTab }) {
  return (
    <nav className="mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border p-1" aria-label="Arcade games">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition lg:px-4",
            active === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span className="lg:hidden">{t.short}</span>
          <span className="hidden lg:inline">{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
