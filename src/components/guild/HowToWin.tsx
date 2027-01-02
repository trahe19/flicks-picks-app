import Link from "next/link";
import { DollarSign, TrendingUp, Newspaper, Users, Sparkles, Trophy, Layers } from "lucide-react";
import { BONUSES, parseRules, type ScoringRules } from "@/utils/scoring-rules";
import { ACTOR_SHARE_BY_BILLING, DIRECTOR_SHARE } from "@/utils/talent";

/** What each bonus takes, in plain words (no formulas). */
const BONUS_HOW: Record<string, string> = {
  critics_pick: "Critics rave: a top-tier review score",
  crowd_pleaser: "Audiences love it: an 8+ on IMDb",
  indie_darling: "A small-budget movie critics adore",
  sleeper_hit: "Makes about 4× its budget in its first 4 weeks",
  blockbuster: "A $200M+ first 4 weeks in the US",
};

/**
 * How to win, in plain words: where FlicksPoints come from, the bonuses, how actors and directors
 * score, and the strategy that follows. Shows only what this guild's rules turn on. No formulas.
 */
export function HowToWin({ scoringConfig, talentOn = true, maxStarters = 2, defaultOpen = false }: { scoringConfig?: unknown; talentOn?: boolean; maxStarters?: number; defaultOpen?: boolean }) {
  const rules: ScoringRules = parseRules(scoringConfig);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const ways = [
    rules.categories.gross && { icon: DollarSign, title: "Box office", text: "US ticket sales in a movie's first 4 weeks. Bigger is better, but the points taper off for mega-grosses, so a $400M movie isn't worth four $100M ones." },
    rules.categories.profit && { icon: TrendingUp, title: "Profit", text: "How it does against its budget. Doubling its budget is a big plus; flopping against a huge budget costs you points." },
    rules.categories.critics && { icon: Newspaper, title: "Critics", text: "Rotten Tomatoes and Metacritic. Great reviews add points; a critical bomb subtracts." },
    rules.categories.audience && { icon: Users, title: "Audience", text: "The IMDb audience rating. Above-average movies add points, duds lose a few." },
  ].filter(Boolean) as Array<{ icon: typeof DollarSign; title: string; text: string }>;
  const bonuses = BONUSES.filter((b) => rules.bonuses[b.key]);

  return (
    <details open={defaultOpen} className="scoreboard group overflow-hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
        <span>
          <span className="eyebrow block text-primary/80">The rules, quick</span>
          <span className="text-lg font-bold">How to win</span>
        </span>
        <span className="text-xs text-muted-foreground group-open:hidden">Tap to open</span>
      </summary>
      <div className="space-y-5 border-t border-white/8 px-5 pb-5 pt-4 text-sm">
        <p className="text-muted-foreground">
          Each month, your starters score <b className="text-foreground">FlicksPoints</b> from their first 4 weeks in theaters. Beat your opponent&apos;s total for that month to win the matchup.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          {ways.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3">
              <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>
                <b>{title}.</b> <span className="text-muted-foreground">{text}</span>
              </p>
            </div>
          ))}
        </div>

        {bonuses.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-2 font-semibold">
              <Sparkles className="size-4 text-primary" /> Bonuses
            </p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {bonuses.map((b) => (
                <li key={b.key} className="flex items-baseline gap-2">
                  <span className="num shrink-0 text-lg text-primary">+{b.points}</span>
                  <span>
                    <b>{b.label}</b> <span className="text-muted-foreground">· {BONUS_HOW[b.key] ?? b.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {talentOn && (
          <p className="flex gap-3">
            <Users className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              <b>Actors &amp; directors</b>{" "}
              <span className="text-muted-foreground">
                earn a share of their movie&apos;s points that month: a lead gets {pct(ACTOR_SHARE_BY_BILLING[0] ?? 0)}, a co-lead {pct(ACTOR_SHARE_BY_BILLING[1] ?? 0)}, the director {pct(DIRECTOR_SHARE)}. Only movies opening in their month count.
              </span>
            </span>
          </p>
        )}

        <div>
          <p className="mb-2 flex items-center gap-2 font-semibold">
            <Layers className="size-4 text-primary" /> How to win
          </p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Up to {maxStarters} movies start each month. Stack a big month to dominate it, but every stacked month leaves a gap somewhere else.</li>
            <li>Fill your gaps from the Vault: blind bids with Vault Bucks, settled every Wednesday.</li>
            <li>Lineups lock when each movie opens, so set your starters before release weekend.</li>
            <li>Smart, well-reviewed movies that earn back their budget often beat pricey blockbusters that flop.</li>
          </ul>
        </div>

        <p className="flex gap-3">
          <Trophy className="mt-0.5 size-4 shrink-0 text-primary" />
          <span className="text-muted-foreground">
            <b className="text-foreground">Playoffs</b> run through awards season: movies you started in their release month score for Golden Globe and Oscar nominations and wins.
          </span>
        </p>

        <Link href="/how-to-play" className="inline-block text-xs text-primary hover:underline">
          Full rules →
        </Link>
      </div>
    </details>
  );
}
