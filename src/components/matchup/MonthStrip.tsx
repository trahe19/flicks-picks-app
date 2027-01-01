import Link from "next/link";
import { cn } from "@/lib/utils";
import { monthColor } from "@/utils/month-colors";

const SHORT = ["", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export interface MonthTile {
  month: number;
  /** Who you face this month (short), or "Field" (the guild's median score that month). */
  opponent: string | null;
  result: "W" | "L" | "T" | null;
  score: string | null;
  live: boolean;
}

/** The season's months as ticket stubs: tap one to see that month's matchup. */
export function MonthStrip({ tiles, selected, basePath }: { tiles: MonthTile[]; selected: number; basePath: string }) {
  return (
    <nav aria-label="Months" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
      {tiles.map((t) => {
        const on = t.month === selected;
        return (
          <Link
            key={t.month}
            href={`${basePath}?month=${t.month}`}
            aria-current={on ? "page" : undefined}
            className={cn(
              "ticket group relative flex w-[5.5rem] shrink-0 flex-col overflow-hidden rounded-xl border text-center transition",
              on ? "border-primary shadow-[0_0_24px_-6px_rgba(245,185,66,0.6)]" : "border-white/10 hover:border-white/30",
            )}
          >
            <span className="num block py-1 text-xl leading-none text-black" style={{ background: monthColor(t.month), opacity: on ? 1 : 0.85 }}>
              {SHORT[t.month]}
            </span>
            <span className={cn("flex flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2", on ? "bg-primary/10" : "bg-white/[0.03]")}>
              <span className="w-full truncate text-[11px] text-muted-foreground">{t.opponent ? (t.opponent === "Field" ? "vs the Field" : `vs ${t.opponent}`) : "—"}</span>
              {t.result ? (
                <span className={cn("num text-lg leading-none", t.result === "W" ? "text-emerald-400" : t.result === "L" ? "text-rose-400" : "text-foreground")}>
                  {t.result} <span className="text-sm text-foreground/80">{t.score}</span>
                </span>
              ) : t.live ? (
                <span className="eyebrow flex items-center gap-1 text-[11px] text-primary">
                  <span className="size-1.5 animate-pulse rounded-full bg-primary" /> Live
                </span>
              ) : (
                <span className="eyebrow text-[11px] text-muted-foreground">Upcoming</span>
              )}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
