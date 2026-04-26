import type { DraftStrategy } from "@/types/draft";

/**
 * Snake draft: round 1 goes 1→N, round 2 goes N→1, alternating.
 * Used in most fantasy formats as the fairest distribution.
 */
export class SnakeDraftStrategy implements DraftStrategy {
  readonly format = "snake" as const;

  getCriticForPick(pickIndex: number, criticIds: string[]): string {
    const n = criticIds.length;
    const round = Math.floor(pickIndex / n);
    const posInRound = pickIndex % n;
    const isEvenRound = round % 2 === 0;
    const idx = isEvenRound ? posInRound : n - 1 - posInRound;
    return criticIds[idx];
  }

  getPickInRound(pickIndex: number, criticCount: number): number {
    return (pickIndex % criticCount) + 1;
  }

  getRound(pickIndex: number, criticCount: number): number {
    return Math.floor(pickIndex / criticCount) + 1;
  }
}
