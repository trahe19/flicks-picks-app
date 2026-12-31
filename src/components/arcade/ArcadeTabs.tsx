import Link from "next/link";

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
  { key: "oscars", href: "/arcade/ballot", label: "Awards Ballot", short: "Ballot" },
];

/** One row to jump between every Arcade game. */
export function ArcadeTabs({ active }: { active: ArcadeTab }) {
  return (
    <nav className="fp-pills mx-auto" aria-label="Arcade games">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className="fp-pill px-3 lg:px-4"
        >
          <span className="lg:hidden">{t.short}</span>
          <span className="hidden lg:inline">{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
