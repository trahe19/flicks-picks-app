/**
 * A/B tests: everyone lands in the same group every time (hash of user id + test name),
 * so we can compare groups fairly. Add a test here, read its variant where the behavior
 * forks, and log `variant` on the events you'll compare (see events.service).
 */
export const EXPERIMENTS = {
  /** Lobby "Everyone" tab: quality-ranked (a) vs. newest first (b). */
  lobby_rank: ["top", "newest"],
} as const;

export type Experiment = keyof typeof EXPERIMENTS;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function variantFor<E extends Experiment>(userId: string, test: E): (typeof EXPERIMENTS)[E][number] {
  const options = EXPERIMENTS[test];
  return options[hash(`${test}:${userId}`) % options.length];
}
