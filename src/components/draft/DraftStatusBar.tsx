"use client";

import { useEffect, useState } from "react";
import { Clock, Film, Zap, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { formatDraftStatus, formatDraftFormat, getStatusVariant } from "@/utils/draft-format.utils";
import type { Draft } from "@/types";
import type { Profile } from "@/types/critic";

type Participant = Pick<Profile, "id" | "display_name" | "avatar_url">;

interface DraftStatusBarProps {
  guildName: string;
  draft: Draft;
  currentPickIndex: number;
  currentCriticId: string;
  timeRemainingSeconds: number;
  isMyTurn: boolean;
  participants: Participant[];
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

function TimerDisplay({ seconds, active }: { seconds: number; active: boolean }) {
  const isWarning = seconds < 20 && seconds >= 10;
  const isUrgent  = seconds < 10;

  return (
    <div
      className={cn(
        "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tabular-nums transition-colors",
        !active && "opacity-40",
        active && !isWarning && !isUrgent && "bg-white/10 text-foreground",
        isWarning && "bg-amber-500/20 text-amber-400",
        isUrgent  && "bg-red-500/25 text-red-400 animate-pulse"
      )}
    >
      <Clock className={cn("size-3.5", isUrgent && "animate-spin")} />
      <span>{seconds}s</span>
    </div>
  );
}

export function DraftStatusBar({
  guildName,
  draft,
  currentPickIndex,
  currentCriticId,
  timeRemainingSeconds,
  isMyTurn,
  participants,
  currentUserId,
}: DraftStatusBarProps) {
  const [timeLeft, setTimeLeft] = useState(timeRemainingSeconds);

  // The timer resets after each pick because DraftRoom keys this component
  // by currentPickIndex, which remounts it with the fresh server value.

  // Countdown
  useEffect(() => {
    if (draft.status !== "active") return;
    const id = setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => clearInterval(id);
  }, [draft.status]);

  const criticCount   = draft.draft_order.length;
  const totalPicks    = draft.rounds * criticCount;
  const progressPct   = totalPicks > 0 ? Math.round((currentPickIndex / totalPicks) * 100) : 0;
  const currentRound  = Math.floor(currentPickIndex / criticCount) + 1;
  const pickInRound   = (currentPickIndex % criticCount) + 1;
  const participantMap = Object.fromEntries(participants.map((p) => [p.id, p]));
  const onClockP      = participantMap[currentCriticId];

  return (
    <div
      className={cn(
        "glass-card rounded-xl px-5 py-3 flex flex-col gap-3",
        isMyTurn && draft.status === "active" && "neon-edge-cyan"
      )}
    >
      {/* ── Your-turn banner ─────────────────────────────────────────── */}
      {isMyTurn && draft.status === "active" && (
        <div
          className="flex items-center gap-2 text-sm font-bold rounded-lg px-3 py-1.5 -mx-1"
          style={{
            background: "linear-gradient(90deg, oklch(0.82 0.18 200 / 12%), transparent)",
            color: "var(--neon-cyan)",
          }}
        >
          <Zap className="size-4 animate-pulse" />
          Your pick is up — make your selection below
          <ChevronRight className="size-4 ml-auto" />
        </div>
      )}

      {/* ── Main row ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-4">

        {/* Left: guild + pick meta */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <Film className="size-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider truncate">
              {guildName} · {formatDraftFormat(draft.format)} Draft · Season {draft.season_year}
            </span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {draft.status === "active" ? (
              <>
                <span className="text-base font-bold leading-tight">
                  Round {currentRound} of {draft.rounds}
                </span>
                <span className="text-muted-foreground text-sm">
                  Pick {pickInRound} of {criticCount}
                </span>
                <span className="text-xs text-muted-foreground">
                  {totalPicks - currentPickIndex} remaining
                </span>
              </>
            ) : (
              <span className="text-base font-bold capitalize">
                {formatDraftStatus(draft.status)}
              </span>
            )}
          </div>
        </div>

        {/* Center: on-the-clock */}
        {draft.status === "active" && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-muted-foreground">On the clock:</span>
            <Avatar className="size-6">
              <AvatarImage src={onClockP?.avatar_url ?? undefined} />
              <AvatarFallback className="text-xs">
                {getInitials(onClockP?.display_name ?? "?")}
              </AvatarFallback>
            </Avatar>
            <span
              className={cn(
                "text-sm font-semibold",
                isMyTurn ? "text-[var(--neon-cyan)]" : "text-foreground"
              )}
            >
              {currentCriticId === currentUserId
                ? "You!"
                : onClockP?.display_name ?? "…"}
            </span>
          </div>
        )}

        {/* Right: timer + badge */}
        <div className="flex items-center gap-2 shrink-0">
          {draft.status === "active" && (
            <TimerDisplay seconds={timeLeft} active={draft.status === "active"} />
          )}
          <Badge variant={getStatusVariant(draft.status)} className="capitalize">
            {formatDraftStatus(draft.status)}
          </Badge>
        </div>
      </div>

      {/* ── Progress bar ─────────────────────────────────────────────── */}
      {draft.status !== "pending" && (
        <div>
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>Draft progress</span>
            <span>{currentPickIndex} / {totalPicks}</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${progressPct}%`,
                background: "linear-gradient(90deg, var(--neon-blue), var(--neon-cyan))",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
