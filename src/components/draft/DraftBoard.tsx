"use client";

import { useState, useEffect } from "react";
import { Film, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MovieSearch } from "@/components/movie/MovieSearch";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { DraftBoardState, DraftPickWithMovie } from "@/types";

interface DraftBoardProps {
  state: DraftBoardState;
  currentUserId: string;
  onPick: (movieId: string) => Promise<void>;
}

export function DraftBoard({ state, currentUserId, onPick }: DraftBoardProps) {
  const { draft, picks, currentCriticId, timeRemainingSeconds, isMyTurn } = state;
  const [picking, setPicking] = useState(false);

  async function handlePick(movie: { id: string }) {
    if (!isMyTurn) return;
    setPicking(true);
    try {
      await onPick(movie.id);
    } finally {
      setPicking(false);
    }
  }

  const draftedIds = picks.map((p) => p.movie_id);

  return (
    <div className="space-y-4">
      {/* Status bar */}
      <div className="flex items-center justify-between rounded-xl border bg-card p-4">
        <div>
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">On the Clock</p>
          <p className="font-semibold mt-0.5">
            {isMyTurn ? "Your pick!" : `Waiting for critic...`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {draft.status === "active" && (
            <div className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold",
              timeRemainingSeconds < 15 ? "bg-destructive/20 text-destructive" : "bg-muted"
            )}>
              <Clock className="size-4" />
              {timeRemainingSeconds}s
            </div>
          )}
          <Badge variant={draft.status === "active" ? "gold" : "secondary"} className="capitalize">
            {draft.status}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Movie picker (left / main) */}
        <div className="lg:col-span-2 space-y-3">
          {isMyTurn && (
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <p className="text-sm font-medium">Search and select your pick</p>
              <MovieSearch
                onSelect={handlePick}
                excludeIds={draftedIds}
                placeholder="Search for a movie to draft…"
              />
              {picking && <p className="text-xs text-muted-foreground">Submitting pick…</p>}
            </div>
          )}

          {/* Pick log */}
          <div className="rounded-xl border bg-card overflow-hidden">
            <div className="px-4 py-2 border-b bg-muted/20">
              <p className="text-xs font-medium text-muted-foreground">Pick History</p>
            </div>
            <div className="divide-y max-h-96 overflow-y-auto">
              {picks.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted-foreground text-center">
                  No picks yet. Draft is underway!
                </p>
              ) : (
                [...picks].reverse().map((pick) => (
                  <DraftPickRow key={pick.id} pick={pick} />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Draft order sidebar */}
        <div className="rounded-xl border bg-card overflow-hidden self-start">
          <div className="px-4 py-2 border-b bg-muted/20">
            <p className="text-xs font-medium text-muted-foreground">Draft Order</p>
          </div>
          <div className="divide-y">
            {draft.draft_order.map((criticId, i) => {
              const isCurrent = criticId === currentCriticId && draft.status === "active";
              const isMe = criticId === currentUserId;
              return (
                <div key={criticId} className={cn("flex items-center gap-3 px-4 py-2.5", isCurrent && "bg-primary/10")}>
                  <span className="text-xs text-muted-foreground w-4">{i + 1}</span>
                  <Avatar className="size-6">
                    <AvatarFallback className="text-xs">{criticId.slice(-2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm flex-1 truncate">{isMe ? "You" : `Critic ${i + 1}`}</span>
                  {isCurrent && <Film className="size-3.5 text-primary shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function DraftPickRow({ pick }: { pick: DraftPickWithMovie }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <span className="text-xs text-muted-foreground tabular-nums w-8">
        {pick.round}.{pick.pick_number}
      </span>
      <Avatar className="size-6 shrink-0">
        <AvatarImage src={pick.critic.avatar_url ?? undefined} />
        <AvatarFallback className="text-xs">
          {pick.critic.display_name.slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span className="text-xs text-muted-foreground truncate">{pick.critic.display_name}</span>
      <span className="text-sm font-medium ml-auto truncate">{pick.movie.title}</span>
    </div>
  );
}
