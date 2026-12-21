import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "monthly", href: "/arcade/monthly", label: "Monthly Challenge", short: "Monthly" },
  { key: "draft", href: "/arcade", label: "GOAT Draft", short: "GOAT Draft" },
  { key: "boxoffice", href: "/arcade/box-office", label: "Box Office Call", short: "Box Office" },
  { key: "oscars", href: "/arcade/oscars", label: "Oscar Ballot", short: "Oscars" },
  { key: "greats", href: "/arcade/greats", label: "All-Time Greats", short: "Greats" },
];

/** Sub-navigation for the Arcade tab. */
export function ArcadeTabs({ active }: { active: "monthly" | "draft" | "greats" | "boxoffice" | "oscars" }) {
  return (
    <nav className="mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border p-1">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition sm:px-4",
            active === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span className="sm:hidden">{t.short}</span>
          <span className="hidden sm:inline">{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
