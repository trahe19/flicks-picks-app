"use client";

import { Film, Clock, ArrowRight } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { getNextPickIndexForCritic } from "@/utils/draft-board.utils";
import type { Draft } from "@/types";
import type { Profile } from "@/types/critic";

type Participant = Pick<Profile, "id" | "display_name" | "avatar_url">;

interface DraftOrderPanelProps {
  draft: Draft;
  participants: Participant[];
  currentPickIndex: number;
  currentCriticId: string;
  currentUserId: string;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function DraftOrderPanel({
  draft,
  participants,
  currentPickIndex,
  currentCriticId,
  currentUserId,
}: DraftOrderPanelProps) {
  const participantMap = Object.fromEntries(participants.map((p) => [p.id, p]));
  const criticCount = draft.draft_order.length;

  return (
    <div className="glass-card rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/8">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Draft Order
        </p>
      </div>

      <div className="divide-y divide-white/5">
        {draft.draft_order.map((criticId, pos) => {
          const p = participantMap[criticId] ?? {
            id: criticId,
            display_name: `Critic ${pos + 1}`,
            avatar_url: null,
          };
          const isCurrent = criticId === currentCriticId && draft.status === "active";
          const isMe = criticId === currentUserId;
          const initials = getInitials(p.display_name);

          // How many picks until this critic's next turn
          const nextPickIndex = draft.status === "active"
            ? getNextPickIndexForCritic(criticId, currentPickIndex, draft)
            : null;
          const picksAway = nextPickIndex !== null ? nextPickIndex - currentPickIndex : null;

          return (
            <div
              key={criticId}
              className={cn(
                "flex items-center gap-3 px-4 py-2.5 transition-colors",
                isCurrent && "bg-(--neon-cyan)/8",
                isMe && !isCurrent && "bg-(--neon-gold)/4"
              )}
            >
              {/* Position number */}
              <span className="text-xs text-muted-foreground w-4 tabular-nums shrink-0">
                {pos + 1}
              </span>

              {/* Avatar */}
              <Avatar className="size-7 shrink-0">
                <AvatarImage src={p.avatar_url ?? undefined} />
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>

              {/* Name */}
              <div className="flex-1 min-w-0">
                <p
                  className={cn(
                    "text-sm truncate leading-tight",
                    isCurrent
                      ? "font-bold text-(--neon-cyan)"
                      : isMe
                      ? "font-semibold text-(--neon-gold)"
                      : "text-foreground"
                  )}
                >
                  {isMe ? "You" : p.display_name}
                </p>
                {draft.status === "active" && (
                  <p className="text-[10px] text-muted-foreground">
                    {isCurrent ? "Picking now" :
                      picksAway !== null ? `${picksAway} pick${picksAway !== 1 ? "s" : ""} away` :
                      "Done drafting"}
                  </p>
                )}
              </div>

              {/* Status icon */}
              <div className="shrink-0">
                {isCurrent ? (
                  <Film className="size-4 animate-pulse" style={{ color: "var(--neon-cyan)" }} />
                ) : draft.status === "active" && picksAway !== null && picksAway <= 3 ? (
                  <Clock className="size-3.5 text-amber-400" />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {/* Snake direction indicator */}
      {draft.format === "snake" && draft.status === "active" && (
        <div className="px-4 py-2 border-t border-white/8">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <ArrowRight className="size-3" />
            <span>
              Round {Math.floor(currentPickIndex / criticCount) + 1}:{" "}
              {Math.floor(currentPickIndex / criticCount) % 2 === 0
                ? "picking forward →"
                : "picking in reverse ←"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
