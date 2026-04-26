import type { DraftStrategy } from "@/types/draft";

/**
 * Auction draft: nominators cycle linearly; all critics bid simultaneously.
 * The strategy only governs who NOMINATES — bidding logic is handled separately.
 * This is a stub; full auction bidding requires real-time WebSocket orchestration.
 */
export class AuctionDraftStrategy implements DraftStrategy {
  readonly format = "auction" as const;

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
