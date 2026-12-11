import type { MovieStats } from "@/types";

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
}: {
  stats: MovieStats | null;
  anticipationRank: number | null;
}) {
  const rows: Array<{ label: string; value: string | null; pending: string }> = [
    {
      label: "Anticipation rank",
      value: anticipationRank ? `#${anticipationRank}` : null,
      pending: "Released",
    },
    { label: "Box office", value: formatMoney(stats?.box_office_usd), pending: "After release" },
    {
      label: "Rotten Tomatoes",
      value: stats?.rt_score != null ? `${stats.rt_score}%` : null,
      pending: "When reviews land",
    },
    {
      label: "Metacritic",
      value: stats?.meta_score != null ? `${stats.meta_score}` : null,
      pending: "When reviews land",
    },
    {
      label: "IMDb",
      value: stats?.imdb_rating != null ? `${stats.imdb_rating}/10` : null,
      pending: "When reviews land",
    },
    {
      label: "Award wins",
      value: stats?.award_wins ? `${stats.award_wins}` : null,
      pending: "Awards season",
    },
  ];

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="mb-4 text-lg font-bold">Fantasy stats</h2>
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
    </section>
  );
}
