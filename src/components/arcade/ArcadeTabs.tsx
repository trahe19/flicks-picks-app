import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "monthly", href: "/arcade/monthly", label: "Monthly Challenge" },
  { key: "draft", href: "/arcade", label: "GOAT Draft" },
  { key: "greats", href: "/arcade/greats", label: "All-Time Greats" },
];

/** Sub-navigation for the Arcade tab. */
export function ArcadeTabs({ active }: { active: "monthly" | "draft" | "greats" }) {
  return (
    <nav className="mx-auto flex w-fit gap-1 rounded-full border p-1">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cn(
            "rounded-full px-4 py-1.5 text-sm font-medium transition",
            active === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
