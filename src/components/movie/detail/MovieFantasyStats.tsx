import { ExternalLink } from "lucide-react";
import type { MovieStats } from "@/types";
import { adjustsForInflation, toTodaysDollars } from "@/utils/inflation";

function formatMoney(usd: number | null | undefined) {
  if (!usd) return null;
  if (usd >= 1_000_000_000) return `$${(usd / 1_000_000_000).toFixed(2)}B`;
  return `$${Math.round(usd / 1_000_000)}M`;
}

/**
 * The numbers that score fantasy points. Before release most are empty,
 * so each one says when it will show up instead of showing a zero.
 */
export function MovieFantasyStats({
  stats,
  anticipationRank,
  released: isOut = false,
  points,
  tmdbId,
  imdbId,
  year,
}: {
  stats: MovieStats | null;
  anticipationRank: number | null;
  /** Out in theaters already: missing numbers read "Not on file" instead of "After release". */
  released?: boolean;
  points?: number | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  /** Release year: older movies show (and score) their money in today's dollars. */
  year?: number | null;
}) {
  const adjusted = adjustsForInflation(year);
  const today = (usd: number | null | undefined) => (adjusted ? toTodaysDollars(usd, year) : usd);
  const money = (usd: number | null | undefined) => {
    const v = formatMoney(today(usd));
    return v && adjusted ? `${v} today (${formatMoney(usd) ?? "<$1M"} in ${year})` : v;
  };
  // Only a movie that has actually opened counts as released: early festival reviews don't make it scoreable.
  const released = isOut;
  const missing = (later: string) => (released ? "Not on file" : later);
  const rows: Array<{ label: string; value: string | null; pending: string }> = [
    ...(anticipationRank ? [{ label: "Anticipation rank", value: `#${anticipationRank}`, pending: "" }] : []),
    { label: "Box office", value: money(stats?.box_office_usd), pending: missing("After release") },
    { label: "Budget", value: money(stats?.budget_usd), pending: "Not reported" },
    {
      label: "Rotten Tomatoes",
      value: stats?.rt_score != null ? `${stats.rt_score}%` : null,
      pending: missing("When reviews land"),
    },
    {
      label: "Metacritic",
      value: stats?.meta_score != null ? `${stats.meta_score}` : null,
      pending: missing("When reviews land"),
    },
    {
      label: "IMDb",
      value: stats?.imdb_rating != null ? `${stats.imdb_rating}/10` : null,
      pending: missing("When reviews land"),
    },
    {
      label: "Award wins",
      value: stats?.award_wins ? `${stats.award_wins}` : null,
      pending: released ? (stats ? "None" : "Not on file") : "Awards season",
    },
  ];

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="text-lg font-bold">Fantasy stats</h2>
      {points != null && released ? (
        <p className="mb-4 mt-1 text-3xl num tabular-nums text-primary">
          {points.toFixed(1)} <span className="text-sm font-medium text-muted-foreground">FlicksPoints</span>
        </p>
      ) : (
        <div className="mb-4" />
      )}
      <dl className="space-y-3">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4 text-sm">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className={row.value ? "font-semibold" : "text-xs text-white/40"}>
              {row.value ?? row.pending}
            </dd>
          </div>
        ))}
      </dl>
      {(imdbId || tmdbId) && (
        <div className="mt-4 flex gap-4 border-t border-white/10 pt-3 text-xs">
          {imdbId && (
            <a href={`https://www.imdb.com/title/${imdbId}/`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-muted-foreground hover:text-foreground">
              IMDb <ExternalLink className="size-3" />
            </a>
          )}
          {tmdbId && (
            <a href={`https://letterboxd.com/tmdb/${tmdbId}/`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-muted-foreground hover:text-foreground">
              Letterboxd reviews <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      )}
    </section>
  );
}
