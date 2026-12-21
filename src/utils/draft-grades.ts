/** Draft analyzer (pure): grade each team's draft from projected points. */

export interface GradedPick {
  round: number;
  pick: number;
  key: string;
  title: string;
  proj: number;
  month: number | null;
}

export interface TeamGrade {
  critic_id: string;
  total: number;
  grade: string;
  bestValue: GradedPick | null;
  biggestReach: GradedPick | null;
  emptyMonths: number[];
}

const LETTERS: Array<[number, string]> = [
  [1.2, "A+"],
  [0.7, "A"],
  [0.35, "A-"],
  [0.1, "B+"],
  [-0.1, "B"],
  [-0.35, "B-"],
  [-0.7, "C+"],
  [-1.2, "C"],
  [-Infinity, "D"],
];

export function letter(z: number): string {
  return LETTERS.find(([cut]) => z >= cut)![1];
}

/**
 * Value of a pick = its projection minus what that draft slot usually returns
 * (the average projection of every pick made in the same round).
 */
export function gradeDraft(teams: Array<{ critic_id: string; picks: GradedPick[] }>, seasonMonths: number[]): TeamGrade[] {
  const all = teams.flatMap((t) => t.picks);
  const roundAvg = new Map<number, number>();
  for (const r of new Set(all.map((p) => p.round))) {
    const list = all.filter((p) => p.round === r);
    roundAvg.set(r, list.reduce((n, p) => n + p.proj, 0) / list.length);
  }
  const totals = teams.map((t) => t.picks.reduce((n, p) => n + p.proj, 0));
  const mean = totals.reduce((n, x) => n + x, 0) / Math.max(1, totals.length);
  const sd = Math.sqrt(totals.reduce((n, x) => n + (x - mean) ** 2, 0) / Math.max(1, totals.length)) || 1;
  return teams.map((t, i) => {
    const value = (p: GradedPick) => p.proj - (roundAvg.get(p.round) ?? 0);
    const sorted = [...t.picks].sort((a, b) => value(b) - value(a));
    const covered = new Set(t.picks.map((p) => p.month).filter((m): m is number => m !== null));
    return {
      critic_id: t.critic_id,
      total: Math.round(totals[i] * 10) / 10,
      grade: letter((totals[i] - mean) / sd),
      bestValue: sorted[0] && value(sorted[0]) > 0 ? sorted[0] : null,
      biggestReach: sorted.length && value(sorted[sorted.length - 1]) < 0 ? sorted[sorted.length - 1] : null,
      emptyMonths: seasonMonths.filter((m) => !covered.has(m)),
    };
  });
}
