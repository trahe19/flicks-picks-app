/** The monthly start-or-sit column, written from projections (pure). */
export interface StartSitInput {
  movie_id: string;
  title: string;
  points: number;
  rank: number;
  edge: number;
  buzzRank: number;
  why: string[];
}

export interface Tip {
  kind: "start" | "sit" | "sleeper";
  movie_id: string;
  title: string;
  headline: string;
  body: string;
}

/** Ordered tips: the safest starts first, then sleepers, then sits. */
export function startSitTips(list: StartSitInput[]): Tip[] {
  const tips: Tip[] = [];
  const used = new Set<string>();
  const add = (t: Tip) => {
    if (used.has(t.movie_id)) return;
    used.add(t.movie_id);
    tips.push(t);
  };
  for (const p of list.slice(0, 3)) {
    add({ kind: "start", movie_id: p.movie_id, title: p.title, headline: `Start ${p.title}`, body: `Projected #${p.rank} this month. ${p.why.slice(1, 2).join(" ") || "The buzz is real and nothing stands in its way."}` });
  }
  for (const p of list.filter((x) => x.buzzRank > 6 && x.edge >= 1.04 && x.rank <= 15).slice(0, 3)) {
    add({ kind: "sleeper", movie_id: p.movie_id, title: p.title, headline: `Sleeper: ${p.title}`, body: `Only #${p.buzzRank} in buzz but projected #${p.rank}. ${p.why.slice(1).join(" ")}` });
  }
  for (const p of list.filter((x) => x.buzzRank <= 8 && x.edge <= 0.96).slice(0, 3)) {
    add({ kind: "sit", movie_id: p.movie_id, title: p.title, headline: `Think twice: ${p.title}`, body: `#${p.buzzRank} in buzz, but projected #${p.rank}. ${p.why.slice(1).join(" ")}` });
  }
  return tips;
}

/** Free readers see this many tips; the rest is Premium. */
export const FREE_TIPS = 3;
