import Link from "next/link";
import type { ReactNode } from "react";
import { ArcadeTabs, type ArcadeTab } from "@/components/arcade/ArcadeTabs";
import { cn } from "@/lib/utils";
import { ChallengeButton } from "@/components/duel/ChallengeButton";
import type { DuelGame } from "@/utils/duel";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { easternDay } from "@/utils/streak";
import { DailyGate } from "@/components/arcade/daily/DailyGate";

/** Where each daily keeps its finished game: on your account, and on this device. */
const DAILY: Partial<Record<ArcadeTab, { game: string; key: (day: string) => string; label: (score: number) => string }>> = {
  goat: { game: "goat_daily", key: (d) => `goat-daily-${d}`, label: (s) => `GOAT Draft · ${Math.round(s).toLocaleString()} pts` },
  quiz: { game: "quiz_daily", key: (d) => `quiz-daily-${d}`, label: (s) => `Movie Quiz · ${s} right` },
  frames: { game: "frames_daily", key: (d) => `frames2:${d}`, label: (s) => (s > 0 ? `Frame by Frame · got it in ${s}` : "Frame by Frame · missed it") },
  grid: { game: "grid_daily", key: (d) => `grid2:${d}`, label: (s) => `Movie Grid · ${s}/9` },
  hilo: { game: "hilo_daily", key: (d) => `hilo2:${d}`, label: (s) => `Higher or Lower · streak of ${s}` },
};

/** Your finished result for today's daily, if you're signed in and played it on any device. */
async function playedToday(tab: ArcadeTab): Promise<{ key: string; result: string } | null> {
  const d = DAILY[tab];
  if (!d) return null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const day = easternDay();
    // Results are server-only (no public read policy); the signed-in user id comes from auth above.
    const { data } = await createAdminClient().from("arcade_results").select("score").eq("user_id", user.id).eq("game", d.game as never).eq("round_key", day).maybeSingle();
    return data ? { key: d.key(day), result: d.label(Number(data.score)) } : null;
  } catch {
    return null;
  }
}

/** The frame every daily Arcade game shares: tabs, title, one line of how-to, Daily / Practice, live challenge. */
export async function DailyPage({ tab, href, title, how, practiceHow, practice, duel, wide, after, children }: {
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
  const played = practice ? null : await playedToday(tab);
  return (
    <main className={cn("mx-auto space-y-5 px-4 py-8", wide ? "max-w-5xl" : "max-w-2xl")}>
      <ArcadeTabs active={tab} />
      <header className="space-y-1 text-center">
        <h1 className="arcade-title text-3xl sm:text-4xl">{title}</h1>
        <p className="text-sm text-muted-foreground">{practice ? practiceHow : how}</p>
      </header>
      <nav className="fp-pills mx-auto">
        {[
          { href, label: "Daily", on: !practice },
          { href: `${href}?mode=practice`, label: "Practice", on: practice },
        ].map((t) => (
          <Link key={t.label} href={t.href} aria-current={t.on ? "page" : undefined} className="fp-pill px-4">
            {t.label}
          </Link>
        ))}
      </nav>
      {duel && (
        <div className="flex justify-center">
          <ChallengeButton game={duel} />
        </div>
      )}
      {played ? (
        <DailyGate storageKey={played.key} result={played.result} practiceHref={`${href}?mode=practice`}>
          {children}
        </DailyGate>
      ) : (
        children
      )}
      {after}
    </main>
  );
}
