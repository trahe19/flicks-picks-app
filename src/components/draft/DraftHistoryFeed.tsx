"use client";

import { Film } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { genreColor } from "@/utils/draft-format.utils";
import type { DraftPickWithMovie } from "@/types";

interface DraftHistoryFeedProps {
  picks: DraftPickWithMovie[];
  currentUserId: string;
  /** Number of critics in the draft — used to compute the pick-within-round label. */
  criticCount?: number;
  maxVisible?: number;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Returns "R2·5" style label using overall pick_number and criticCount when available. */
function pickLabel(round: number, pickNumber: number, criticCount?: number): string {
  if (criticCount && criticCount > 0) {
    const pickInRound = ((pickNumber - 1) % criticCount) + 1;
    return `R${round}.${pickInRound}`;
  }
  return `R${round}·#${pickNumber}`;
}

export function DraftHistoryFeed({
  picks,
  currentUserId,
  criticCount,
  maxVisible = 50,
}: DraftHistoryFeedProps) {
  const recent = [...picks].reverse().slice(0, maxVisible);

  return (
    <div className="glass-card rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 border-b border-white/8 shrink-0">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Pick History
          {picks.length > 0 && (
            <span className="ml-2 text-muted-foreground/60 normal-case font-normal">
              {picks.length} pick{picks.length !== 1 ? "s" : ""}
            </span>
          )}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/5 max-h-100">
        {recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
            <Film className="size-8 opacity-20" />
            <p className="text-sm">No picks yet</p>
            <p className="text-xs opacity-60">Draft picks will appear here</p>
          </div>
        ) : (
          recent.map((pick) => {
            const isMe = pick.critic_id === currentUserId;
            const initials = getInitials(pick.critic.display_name);
            const firstGenre = pick.movie.genres?.[0];

            return (
              <div
                key={pick.id}
                className={cn(
                  "flex items-center gap-3 px-4 py-2.5 transition-colors group",
                  isMe && "bg-(--neon-cyan)/4"
                )}
              >
                {/* Pick label */}
                <span className="text-[10px] text-muted-foreground tabular-nums w-12 shrink-0 font-mono">
                  {pickLabel(pick.round, pick.pick_number, criticCount)}
                </span>

                {/* Critic avatar */}
                <Avatar className="size-6 shrink-0">
                  <AvatarImage src={pick.critic.avatar_url ?? undefined} />
                  <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
                </Avatar>

                {/* Critic name */}
                <span
                  className={cn(
                    "text-xs shrink-0 w-20 truncate",
                    isMe ? "text-(--neon-cyan) font-semibold" : "text-muted-foreground"
                  )}
                >
                  {isMe ? "You" : pick.critic.display_name}
                </span>

                {/* Movie info */}
                <div className="flex items-center gap-2 ml-auto min-w-0">
                  {firstGenre && (
                    <span
                      className={cn(
                        "hidden sm:inline-flex text-[9px] px-1.5 py-0.5 rounded-full border shrink-0",
                        genreColor(firstGenre)
                      )}
                    >
                      {firstGenre}
                    </span>
                  )}
                  <span
                    className={cn(
                      "text-sm font-medium truncate text-right",
                      isMe && "text-(--neon-cyan)"
                    )}
                  >
                    {pick.movie.title}
                  </span>
                  {pick.movie.release_year && (
                    <span className="text-xs text-muted-foreground shrink-0">
                      {pick.movie.release_year}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
