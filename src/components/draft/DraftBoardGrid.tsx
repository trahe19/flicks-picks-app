"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DraftPickSlot } from "./DraftPickSlot";
import {
  buildBoardSlots,
  groupSlotsByRound,
  getPickIndexForParticipant,
} from "@/utils/draft-board.utils";
import type { Draft, DraftPickWithMovie } from "@/types";
import type { Profile } from "@/types/critic";

type Participant = Pick<Profile, "id" | "display_name" | "avatar_url">;

interface DraftBoardGridProps {
  draft: Draft;
  picks: DraftPickWithMovie[];
  participants: Participant[];
  currentPickIndex: number;
  currentUserId: string;
  /** "poster" = full-screen board with big poster cells. */
  variant?: "compact" | "poster";
  onOpenMovie?: (movieId: string) => void;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function DraftBoardGrid({
  draft,
  picks,
  participants,
  currentPickIndex,
  currentUserId,
  variant = "compact",
  onOpenMovie,
}: DraftBoardGridProps) {
  // Open on the round being picked, not round 1.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const cur = root.current?.querySelector<HTMLElement>(`[data-round="${Math.floor(currentPickIndex / Math.max(1, draft.draft_order.length))}"]`);
    if (cur && currentPickIndex > draft.draft_order.length) cur.scrollIntoView({ block: "center", behavior: "smooth" });
    // Only when the board first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const columns = `32px repeat(${draft.draft_order.length}, minmax(${variant === "poster" ? 78 : 0}px, ${variant === "poster" ? "108px" : "1fr"}))`;
  const slots     = buildBoardSlots(draft, picks, currentPickIndex);
  const byRound   = groupSlotsByRound(slots);
  const criticCount = draft.draft_order.length;

  // Build a map from pickIndex → slot for O(1) lookups
  const slotByIndex = new Map(slots.map((s) => [s.pickIndex, s]));

  // Participants in fixed draft_order positions
  const participantMap = Object.fromEntries(participants.map((p) => [p.id, p]));
  const orderedParticipants = draft.draft_order.map(
    (id) => participantMap[id] ?? { id, display_name: id.slice(0, 8), avatar_url: null }
  );

  if (byRound.length === 0) {
    return (
      <div className="glass-card rounded-xl p-8 text-center text-sm text-muted-foreground">
        No rounds configured.
      </div>
    );
  }

  return (
    <div ref={root} className="glass-card rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/8 flex items-center gap-2 shrink-0">
        <span className="eyebrow text-muted-foreground">
          Draft Board
        </span>
        <span className="text-xs text-muted-foreground ml-auto">
          {draft.rounds} rounds · {criticCount} critics · {draft.format}
        </span>
      </div>

      {/* Scrollable grid container */}
      <div className="overflow-x-auto">
        <div className={cn("p-3", variant === "poster" ? "min-w-max" : "min-w-[640px]")}>

          {/* Column headers — one per participant in draft_order */}
          <div
            className="grid gap-1.5 mb-1.5 [&>*]:min-w-0"
            style={{ gridTemplateColumns: columns }}
          >
            {/* Round label column header */}
            <div />
            {orderedParticipants.map((p, pos) => {
              const isMe = p.id === currentUserId;
              return (
                <div
                  key={p.id}
                  className={cn(
                    "flex items-center gap-2 px-2 py-1.5 rounded-lg",
                    isMe && "bg-[var(--neon-cyan)]/8"
                  )}
                >
                  <Avatar className="size-6 shrink-0">
                    <AvatarImage src={p.avatar_url ?? undefined} />
                    <AvatarFallback className="text-[10px]">
                      {getInitials(p.display_name)}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    className={cn(
                      "text-xs font-semibold truncate",
                      isMe ? "text-[var(--neon-cyan)]" : "text-foreground"
                    )}
                  >
                    {isMe ? "You" : p.display_name}
                  </span>
                  <span className="text-[10px] text-muted-foreground ml-auto shrink-0">
                    #{pos + 1}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Rows — one per round */}
          {byRound.map((_, roundIndex) => (
            <div
              key={roundIndex}
              data-round={roundIndex}
              className="grid gap-1.5 mb-1.5 scroll-mt-28 [&>*]:min-w-0"
              style={{ gridTemplateColumns: columns }}
            >
              {/* Round label */}
              <div className={cn("flex justify-center", variant === "poster" ? "items-start pt-2" : "items-center")}>
                <span className="num text-sm text-muted-foreground">R{roundIndex + 1}</span>
              </div>

              {/* One cell per participant column */}
              {orderedParticipants.map((p, participantPos) => {
                const pickIndex = getPickIndexForParticipant(
                  participantPos,
                  roundIndex,
                  criticCount,
                  draft.format
                );
                const slot = slotByIndex.get(pickIndex);
                const isMySlot = p.id === currentUserId;

                if (!slot) return <div key={p.id} className={variant === "poster" ? "aspect-2/3" : "h-11"} />;

                return (
                  <DraftPickSlot
                    key={`${roundIndex}-${participantPos}`}
                    slot={slot}
                    participant={p}
                    isMySlot={isMySlot}
                    variant={variant}
                    onOpenMovie={onOpenMovie}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
