import { cn } from "@/lib/utils";
import type { MovieWithStats } from "@/types/movie";

/**
 * Arcade-style meter bars on a movie page: Hype, Profitability, Trade worth and Awards buzz, each 0–10
 * lit segments (green → amber → red). Built from what we already know about the movie; a meter we
 * can't fill yet (no budget, not out yet) is left off rather than guessed.
 */
const SEGMENTS = 12;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function levels(m: MovieWithStats, anticipationRank: number | null, released: boolean) {
  const s = m.stats;
  const out: Array<{ label: string; value: number; note: string }> = [];

  // Hype: how much people are looking it up right now (log scale) and where it sits in the season.
  // Only before release: once a movie is out, today's buzz says nothing about the hype it had
  // going in, and there's no history of popularity to look back at.
  const pop = clamp(Math.log10(1 + (m.popularity ?? 0)) / Math.log10(400));
  const rank = anticipationRank ? clamp(1 - (anticipationRank - 1) / 60) : 0;
  if (!released) out.push({ label: "Hype", value: Math.max(pop, rank), note: anticipationRank ? `#${anticipationRank} most anticipated` : "How much it's buzzing" });

  // Profitability: earnings against budget, once it's out and both are known.
  const budget = s?.budget_usd;
  if (released && s?.box_office_usd && budget) {
    const x = s.box_office_usd / budget;
    out.push({ label: "Profitability", value: clamp(Math.log2(1 + x) / Math.log2(6)), note: `${x.toFixed(1)}× its budget` });
  }

  // Trade worth: what it's scored so far, or how wanted it is before release.
  if (released && typeof m.fantasy_points === "number") {
    out.push({ label: "Trade worth", value: clamp(m.fantasy_points / 120), note: `${Math.round(m.fantasy_points)} FlicksPoints` });
  } else if (!released && anticipationRank) {
    out.push({ label: "Trade worth", value: rank, note: "Based on how wanted it is" });
  }

  // Oscar buzz: critics plus awards attention.
  const crit = s?.meta_score ?? (s?.rt_score != null ? s.rt_score * 0.85 : null);
  if (crit != null || (s?.award_nominations ?? 0) > 0) {
    const v = clamp(((crit ?? 50) - 55) / 40) * 0.7 + clamp((s?.award_nominations ?? 0) / 60) * 0.3 + clamp((s?.award_wins ?? 0) / 40) * 0.2;
    out.push({ label: "Awards buzz", value: clamp(v), note: s?.award_nominations ? `${s.award_nominations} nominations across award shows` : "From the critics so far" });
  }
  return out;
}

export function MovieMeters({ movie, anticipationRank, released }: { movie: MovieWithStats; anticipationRank: number | null; released: boolean }) {
  const rows = levels(movie, anticipationRank, released);
  if (rows.length < 2) return null;
  return (
    <section aria-label="Movie meters" className="rounded-xl border border-white/10 bg-black/60 p-4">
      <h2 className="eyebrow mb-3 text-center text-muted-foreground">Analytics</h2>
      <ul className="space-y-3">
        {rows.map((r) => {
          const lit = Math.round(r.value * SEGMENTS);
          return (
            <li key={r.label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="eyebrow">{r.label}</span>
                <span className="truncate text-[11px] text-muted-foreground">{r.note}</span>
              </div>
              <div className="flex gap-[3px]" role="meter" aria-label={r.label} aria-valuemin={0} aria-valuemax={10} aria-valuenow={Math.round(r.value * 10)}>
                {Array.from({ length: SEGMENTS }, (_, i) => {
                  const zone = i < SEGMENTS * 0.5 ? "bg-emerald-400" : i < SEGMENTS * 0.8 ? "bg-amber-400" : "bg-rose-500";
                  return <span key={i} className={cn("h-2.5 flex-1 rounded-[2px]", i < lit ? cn(zone, "shadow-[0_0_6px_currentColor]") : "bg-white/10")} />;
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
