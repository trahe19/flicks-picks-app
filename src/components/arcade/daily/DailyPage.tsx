import Link from "next/link";
import type { ReactNode } from "react";
import { ArcadeTabs, type ArcadeTab } from "@/components/arcade/ArcadeTabs";
import { cn } from "@/lib/utils";
import { ChallengeButton } from "@/components/duel/ChallengeButton";
import type { DuelGame } from "@/utils/duel";

/** The frame every daily Arcade game shares: tabs, title, one line of how-to, Daily / Practice, live challenge. */
export function DailyPage({ tab, href, title, how, practiceHow, practice, duel, wide, after, children }: {
  tab: ArcadeTab;
  /** Room for a bigger board (GOAT Draft). */
  wide?: boolean;
  /** Below the game: scoring guides and other fine print. */
  after?: ReactNode;
  /** Live races against friends (Premium). */
  duel?: DuelGame;
  href: string;
  title: string;
  how: string;
  practiceHow: string;
  practice: boolean;
  children: ReactNode;
}) {
  return (
    <main className={cn("mx-auto space-y-5 px-4 py-8", wide ? "max-w-5xl" : "max-w-2xl")}>
      <ArcadeTabs active={tab} />
      <header className="space-y-1 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground">{practice ? practiceHow : how}</p>
      </header>
      <nav className="mx-auto flex w-fit gap-1 rounded-full border p-1 text-sm font-medium">
        {[
          { href, label: "Daily", on: !practice },
          { href: `${href}?mode=practice`, label: "Practice", on: practice },
        ].map((t) => (
          <Link key={t.label} href={t.href} className={cn("rounded-full px-4 py-1.5", t.on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      {duel && (
        <div className="flex justify-center">
          <ChallengeButton game={duel} />
        </div>
      )}
      {children}
      {after}
    </main>
  );
}
