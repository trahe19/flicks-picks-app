import type { DraftFormat, DraftStrategy } from "@/types/draft";
import { SnakeDraftStrategy } from "./snake.strategy";
import { LinearDraftStrategy } from "./linear.strategy";
import { AuctionDraftStrategy } from "./auction.strategy";

const STRATEGIES: Record<string, DraftStrategy> = {
  snake: new SnakeDraftStrategy(),
  linear: new LinearDraftStrategy(),
  auction: new AuctionDraftStrategy(),
};

export function getDraftStrategy(format: DraftFormat): DraftStrategy {
  return STRATEGIES[format] ?? STRATEGIES["snake"];
}

export { SnakeDraftStrategy, LinearDraftStrategy, AuctionDraftStrategy };
