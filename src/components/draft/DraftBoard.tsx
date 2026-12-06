"use client";

import { useState } from "react";
import { Film, Clock, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MovieSearch } from "@/components/movie/MovieSearch";
import { cn } from "@/lib/utils";
import type { DraftBoardState, DraftPickWithMovie } from "@/types";

interface DraftBoardProps {
  state: DraftBoardState;
  currentUserId: string;
  onPick: (movieId: string) => Promise<void>;
}

export function DraftBoard({ state, currentUserId, onPick }: DraftBoardProps) {
  const { draft, picks, currentPickIndex, currentCriticId, timeRemainingSeconds, isMyTurn, participants } = state;
  const [picking, setPicking] = useState(false);

  const criticCount = draft.draft_order.length;
  const totalPicks = draft.rounds * criticCount;
  const progressPct = totalPicks > 0 ? Math.round((currentPickIndex / totalPicks) * 100) : 0;
  const currentRound = Math.floor(currentPickIndex / criticCount) + 1;

  const participantMap = Object.fromEntries(participants.map((p) => [p.id, p]));
  const draftedIds = picks.map((p) => p.movie_id);

  const onClockParticipant = participantMap[currentCriticId];
  const onClockName = currentCriticId === currentUserId
    ? "Your pick!"
    : onClockParticipant?.display_name ?? "Waiting…";

  async function handlePick(movie: { id: string }) {
    if (!isMyTurn || picking) return;
    setPicking(true);
    try {
      await onPick(movie.id);
    } finally {
      setPicking(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-11rem)]">

      {/* ── Status bar ─────────────────────────────────────────────────────── */}
      <div className={cn(
        "glass-card rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4",
        isMyTurn && draft.status === "active" && "neon-edge-cyan"
      )}>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-0.5">
            {draft.status === "active" ? "On the Clock" : "Draft Status"}
          </p>
          <p className={cn(
            "font-bold text-lg leading-tight truncate",
            isMyTurn && draft.status === "active" && "text-(--neon-cyan)"
          )}>
            {draft.status === "active" ? onClockName : (
              draft.status === "completed" ? "Draft complete" : "Draft pending"
            )}
          </p>
          {draft.status === "active" && (
            <p className="text-xs text-muted-foreground mt-0.5">
              Round {currentRound} of {draft.rounds} · Pick {(currentPickIndex % criticCount) + 1} of {criticCount} · {totalPicks - currentPickIndex} remaining
            </p>
          )}
        </div>

        {/* Progress bar */}
        <div className="flex-1 max-w-xs hidden sm:block">
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>Progress</span>
            <span>{currentPickIndex}/{totalPicks}</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${progressPct}%`,
                background: "linear-gradient(90deg, var(--neon-blue), var(--neon-cyan))",
              }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {draft.status === "active" && (
            <div className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
              timeRemainingSeconds < 20 ? "bg-destructive/20 text-destructive" : "bg-white/10"
            )}>
              <Clock className="size-3.5" />
              {timeRemainingSeconds}s
            </div>
          )}
          <Badge variant={draft.status === "active" ? "gold" : "secondary"} className="capitalize">
            {draft.status}
          </Badge>
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row gap-4 lg:flex-1 lg:min-h-0">

        {/* Pick history — scrollable */}
        <div className="glass-card rounded-xl overflow-hidden flex flex-col lg:flex-1 lg:min-h-0">
          <div className="px-4 py-2.5 border-b border-white/8 shrink-0">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Pick History
            </p>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {picks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
                <Film className="size-8 opacity-30" />
                <p className="text-sm">No picks yet — draft is live!</p>
              </div>
            ) : (
              [...picks].reverse().map((pick) => (
                <DraftPickRow
                  key={pick.id}
                  pick={pick}
                  isMe={pick.critic_id === currentUserId}
                />
              ))
            )}
          </div>
        </div>

        {/* Right sidebar */}
        <div className="flex flex-col gap-4 w-full lg:w-72 shrink-0">

          {/* Movie picker — only when it's your turn */}
          {isMyTurn && draft.status === "active" && (
            <div className="glass-card neon-edge-cyan rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Zap className="size-4 shrink-0" style={{ color: "var(--neon-cyan)" }} />
                <p className="text-sm font-semibold" style={{ color: "var(--neon-cyan)" }}>
                  Your pick
                </p>
              </div>
              <MovieSearch
                onSelect={handlePick}
                excludeIds={draftedIds}
                placeholder="Search for a movie…"
              />
              {picking && (
                <p className="text-xs text-muted-foreground animate-pulse">Submitting pick…</p>
              )}
            </div>
          )}

          {/* Draft order */}
          <div className="glass-card rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/8">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Draft Order
              </p>
            </div>
            <div className="divide-y divide-white/5">
              {draft.draft_order.map((criticId, i) => {
                const isCurrent = criticId === currentCriticId && draft.status === "active";
                const isMe = criticId === currentUserId;
                const participant = participantMap[criticId];
                const name = isMe
                  ? "You"
                  : participant?.display_name ?? `Critic ${i + 1}`;
                const initials = (participant?.display_name ?? criticId)
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <div
                    key={criticId}
                    className={cn(
                      "flex items-center gap-3 px-4 py-2.5 transition-colors",
                      isCurrent && "bg-(--neon-cyan)/8"
                    )}
                  >
                    <span className="text-xs text-muted-foreground w-4 tabular-nums">{i + 1}</span>
                    <Avatar className="size-6 shrink-0">
                      <AvatarImage src={participant?.avatar_url ?? undefined} />
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <span className={cn(
                      "text-sm flex-1 truncate",
                      isCurrent ? "font-semibold text-foreground" : "text-muted-foreground",
                      isMe && "font-semibold"
                    )}>
                      {name}
                    </span>
                    {isCurrent && (
                      <Film className="size-3.5 shrink-0" style={{ color: "var(--neon-cyan)" }} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DraftPickRow({ pick, isMe }: { pick: DraftPickWithMovie; isMe: boolean }) {
  const initials = pick.critic.display_name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={cn(
      "flex items-center gap-3 px-4 py-2.5 transition-colors",
      isMe && "bg-(--neon-cyan)/5"
    )}>
      <span className="text-xs text-muted-foreground tabular-nums w-10 shrink-0">
        R{pick.round}.{pick.pick_number}
      </span>
      <Avatar className="size-6 shrink-0">
        <AvatarImage src={pick.critic.avatar_url ?? undefined} />
        <AvatarFallback className="text-xs">{initials}</AvatarFallback>
      </Avatar>
      <span className={cn(
        "text-xs truncate w-20 shrink-0",
        isMe ? "text-(--neon-cyan) font-medium" : "text-muted-foreground"
      )}>
        {pick.critic.display_name}
      </span>
      <span className="text-sm font-medium ml-auto truncate text-right">
        {pick.movie.title}
      </span>
    </div>
  );
}
