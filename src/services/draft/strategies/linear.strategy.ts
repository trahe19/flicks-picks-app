import type { DraftStrategy } from "@/types/draft";

/**
 * Linear (straight) draft: same order every round (1→N, 1→N).
 * First pick gets first pick every round — highest risk/reward.
 */
export class LinearDraftStrategy implements DraftStrategy {
  readonly format = "linear" as const;

  getCriticForPick(pickIndex: number, criticIds: string[]): string {
    return criticIds[pickIndex % criticIds.length];
  }

  getPickInRound(pickIndex: number, criticCount: number): number {
    return (pickIndex % criticCount) + 1;
  }

  getRound(pickIndex: number, criticCount: number): number {
    return Math.floor(pickIndex / criticCount) + 1;
  }
}
