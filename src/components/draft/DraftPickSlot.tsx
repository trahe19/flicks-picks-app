"use client";

import { Film, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { MONTH_SHORT, monthColor, releaseMonth } from "@/utils/month-colors";
import type { BoardSlot } from "@/utils/draft-board.utils";
import type { Profile } from "@/types/critic";

type Participant = Pick<Profile, "id" | "display_name" | "avatar_url">;

interface DraftPickSlotProps {
  slot: BoardSlot;
  participant?: Participant;
  isMySlot: boolean;
  /** "poster" = full-height poster cells for the full-screen board view. */
  variant?: "compact" | "poster";
  /** Opens the movie's scouting card when a filled slot is clicked. */
  onOpenMovie?: (movieId: string) => void;
}


export function DraftPickSlot({ slot, participant, isMySlot, variant = "compact", onOpenMovie }: DraftPickSlotProps) {
  const { pick, isCurrent, isCompleted, isUpcoming } = slot;
  const isPoster = variant === "poster";
  const emptyHeight = isPoster ? "aspect-2/3" : "h-11";

  /* ── Completed pick, poster board ───────────────────────────────── */
  if (isCompleted && pick && isPoster) {
    return (
      <button
        type="button"
        onClick={() => onOpenMovie?.(pick.movie.id)}
        className={cn(
          "group relative block aspect-2/3 w-full overflow-hidden rounded-lg border text-left transition-transform hover:scale-[1.03]",
          isMySlot ? "border-[var(--neon-cyan)]/60 shadow-[0_0_0_1px_var(--primary)]" : "border-white/10"
        )}
        title={pick.movie.title}
      >
        {pick.movie.poster_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pick.movie.poster_url} alt={pick.movie.title} className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-white/4">
            <Film className="size-6 opacity-20" />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/70 to-transparent px-1.5 pb-1 pt-5">
          <p className="line-clamp-2 text-[10px] font-semibold leading-tight text-white">{pick.movie.title}</p>
          <p className="text-[9px] text-white/60">
            R{slot.round}.{slot.pickInRound} · {isMySlot ? "You" : participant?.display_name ?? ""}
          </p>
        </div>
        {releaseMonth(pick.movie.release_date) && (
          <span
            className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase text-black"
            style={{ background: monthColor(releaseMonth(pick.movie.release_date)) }}
          >
            {MONTH_SHORT[releaseMonth(pick.movie.release_date)!]}
          </span>
        )}
        <span className="absolute inset-x-0 top-0 h-1" style={{ background: monthColor(releaseMonth(pick.movie.release_date)) }} />
        {isMySlot && (
          <Star className="absolute right-1.5 top-1.5 size-3.5" style={{ color: "var(--neon-cyan)", fill: "var(--neon-cyan)" }} />
        )}
      </button>
    );
  }

  /* ── Completed pick ─────────────────────────────────────────────── */
  if (isCompleted && pick) {
    // Compact board cell: a slim row (thumbnail, title, month, who), so a whole draft fits on a screen or two.
    const mo = releaseMonth(pick.movie.release_date);
    const person = pick.movie.id.includes(":");
    return (
      <button
        type="button"
        onClick={() => onOpenMovie?.(pick.movie.id)}
        title={pick.movie.title}
        className={cn(
          "flex h-11 w-full items-center gap-1.5 overflow-hidden rounded-md border px-1 text-left transition-colors",
          onOpenMovie && "hover:border-white/25",
          isMySlot ? "border-primary/50 bg-primary/10" : "border-white/8 bg-white/[0.03]",
        )}
      >
        {pick.movie.poster_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pick.movie.poster_url} alt="" className={cn("shrink-0 object-cover", person ? "size-8 rounded-full" : "h-9 w-6 rounded-sm")} />
        ) : (
          <span className="flex h-9 w-6 shrink-0 items-center justify-center rounded-sm bg-white/5"><Film className="size-3 opacity-30" /></span>
        )}
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-xs font-semibold", isMySlot && "text-primary")}>{pick.movie.title}</span>
          <span className="mt-0.5 flex items-center gap-1.5">
            {person ? (
              <span className="eyebrow text-[10px] text-muted-foreground">{pick.movie.id.startsWith("actor:") ? "Actor" : "Director"}</span>
            ) : mo ? (
              <span className="eyebrow rounded-sm px-1 text-[10px] text-black" style={{ background: monthColor(mo) }}>{MONTH_SHORT[mo]}</span>
            ) : null}
            <span className="truncate text-[10px] text-muted-foreground">{isMySlot ? "You" : participant?.display_name ?? ""}</span>
          </span>
        </span>
      </button>
    );
  }

  /* ── Current (on-the-clock) slot ────────────────────────────────── */
  if (isCurrent) {
    return (
      <div
        className={cn("flex flex-col items-center justify-center rounded-lg border-2 animate-pulse", emptyHeight)}
        style={{
          borderColor: isMySlot ? "var(--neon-cyan)" : "var(--neon-gold)",
          background: isMySlot
            ? "oklch(0.64 0.245 25 / 8%)"
            : "oklch(0.84 0.20 70 / 8%)",
          boxShadow: isMySlot
            ? "0 0 16px oklch(0.64 0.245 25 / 20%)"
            : "0 0 16px oklch(0.84 0.20 70 / 20%)",
        }}
      >
        <Film
          className="size-5 mb-1"
          style={{ color: isMySlot ? "var(--neon-cyan)" : "var(--neon-gold)" }}
        />
        <p
          className="text-[10px] font-bold"
          style={{ color: isMySlot ? "var(--neon-cyan)" : "var(--neon-gold)" }}
        >
          {isMySlot ? "Your Pick!" : "On Clock"}
        </p>
        {participant && (
          <p className="text-[9px] text-muted-foreground mt-0.5 truncate px-2 text-center">
            {participant.display_name}
          </p>
        )}
      </div>
    );
  }

  /* ── Upcoming (empty future slot) ───────────────────────────────── */
  const opacity = isUpcoming ? "opacity-30" : "opacity-20";
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-white/10 transition-opacity",
        emptyHeight,
        opacity,
        isMySlot && "border-[var(--neon-cyan)]/20"
      )}
    >
      <Film className="size-4 text-muted-foreground mb-1" />
      {participant && (
        <p className="text-[9px] text-muted-foreground text-center px-1 truncate">
          {participant.display_name}
        </p>
      )}
      <p className="text-[8px] text-muted-foreground/60">
        R{slot.round}.{slot.pickInRound}
      </p>
    </div>
  );
}
