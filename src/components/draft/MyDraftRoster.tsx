"use client";

import { Film, Clapperboard } from "lucide-react";
import { cn } from "@/lib/utils";
import { genreColor } from "@/utils/draft-format.utils";
import { getPicksForCritic } from "@/utils/draft-board.utils";
import type { DraftPickWithMovie, Draft } from "@/types";

interface MyDraftRosterProps {
  picks: DraftPickWithMovie[];
  currentUserId: string;
  draft: Draft;
}

export function MyDraftRoster({ picks, currentUserId, draft }: MyDraftRosterProps) {
  const myPicks = getPicksForCritic(currentUserId, picks);
  const criticCount = draft.draft_order.length;
  const totalRounds = draft.rounds;

  // Group my picks by round
  const byRound: Record<number, DraftPickWithMovie[]> = {};
  for (const pick of myPicks) {
    if (!byRound[pick.round]) byRound[pick.round] = [];
    byRound[pick.round].push(pick);
  }

  // Remaining slots
  const remaining = totalRounds - myPicks.length;

  return (
    <div className="glass-card rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/8 flex items-center gap-2">
        <Clapperboard className="size-3.5" style={{ color: "var(--neon-gold)" }} />
        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--neon-gold)" }}>
          My Slate
        </p>
        <span className="ml-auto text-xs text-muted-foreground">
          {myPicks.length}/{totalRounds} picks
        </span>
      </div>

      {/* Empty state */}
      {myPicks.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 px-4 text-center gap-2">
          <Film className="size-7 opacity-20" />
          <p className="text-sm text-muted-foreground">Your slate is empty</p>
          <p className="text-xs text-muted-foreground/60">
            {draft.status === "active"
              ? "Pick your movies to build your roster"
              : draft.status === "pending"
              ? "Draft hasn't started yet"
              : "No movies drafted"}
          </p>
        </div>
      )}

      {/* Pick list */}
      {myPicks.length > 0 && (
        <div className="divide-y divide-white/5">
          {myPicks.map((pick) => {
            const firstGenre = pick.movie.genres?.[0];
            return (
              <div
                key={pick.id}
                className="flex items-center gap-3 px-4 py-2.5"
              >
                {/* Round badge */}
                <div
                  className="size-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                  style={{
                    background: "oklch(0.84 0.20 70 / 12%)",
                    color: "var(--neon-gold)",
                    border: "1px solid oklch(0.84 0.20 70 / 25%)",
                  }}
                >
                  R{pick.round}
                </div>

                {/* Movie info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: "var(--neon-gold)" }}>
                    {pick.movie.title}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    {pick.movie.release_year && (
                      <span className="text-[10px] text-muted-foreground">
                        {pick.movie.release_year}
                      </span>
                    )}
                    {firstGenre && (
                      <span
                        className={cn(
                          "text-[9px] px-1.5 py-0.5 rounded-full border font-medium",
                          genreColor(firstGenre)
                        )}
                      >
                        {firstGenre}
                      </span>
                    )}
                  </div>
                </div>

                {/* Poster thumbnail or film icon */}
                {pick.movie.poster_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pick.movie.poster_url}
                    alt={pick.movie.title}
                    className="size-9 rounded object-cover shrink-0"
                  />
                ) : (
                  <div className="size-9 rounded bg-white/4 flex items-center justify-center shrink-0">
                    <Film className="size-4 opacity-30" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Remaining picks */}
      {remaining > 0 && draft.status === "active" && (
        <div className="px-4 py-2 border-t border-white/8">
          {Array.from({ length: remaining }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 py-1.5"
            >
              <div
                className="size-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 opacity-30"
                style={{
                  border: "1px dashed oklch(0.84 0.20 70 / 25%)",
                  color: "var(--neon-gold)",
                }}
              >
                R{myPicks.length + i + 1}
              </div>
              <span className="text-xs text-muted-foreground/40 italic">Open pick…</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
