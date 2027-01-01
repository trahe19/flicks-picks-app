/**
 * The season's round-robin schedule, worked out the same way before and after the draft so the
 * preview people plan around is the one that gets played. Critics are ordered by when they joined
 * (ties by id), then paired with the circle method. With an odd number, one critic each month plays
 * "the Field": the guild's median score that month. Pure.
 */
export const FIELD = "__field__";

export interface ScheduledGame {
  month: number;
  a: string;
  /** The opponent, or FIELD when this critic plays the guild median. */
  b: string;
}

export function orderForSchedule(members: Array<{ critic_id: string; joined_at?: string | null }>): string[] {
  return [...members]
    .sort((x, y) => (x.joined_at ?? "").localeCompare(y.joined_at ?? "") || x.critic_id.localeCompare(y.critic_id))
    .map((m) => m.critic_id);
}

export function buildSchedule(orderedIds: string[], months: number[]): ScheduledGame[] {
  if (orderedIds.length < 2) return [];
  const rotation = orderedIds.length % 2 === 0 ? [...orderedIds] : [...orderedIds, FIELD];
  const half = rotation.length / 2;
  const games: ScheduledGame[] = [];
  for (const month of months) {
    for (let i = 0; i < half; i++) {
      const x = rotation[i];
      const y = rotation[rotation.length - 1 - i];
      if (x === FIELD) games.push({ month, a: y, b: FIELD });
      else games.push({ month, a: x, b: y });
    }
    // Circle method: keep the first slot fixed, rotate the rest.
    rotation.splice(1, 0, rotation.pop()!);
  }
  return games;
}

/** The middle score (average of the two middle ones when there's an even count). */
export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
