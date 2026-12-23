"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { soundtrackSongsAction } from "@/app/actions/ratings";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { cn } from "@/lib/utils";
import type { SoundtrackSong } from "@/services/soundtrack.service";

/**
 * A movie's soundtrack songs, each with a 30-second preview. The first is the main one.
 * With `onPick`, tapping a song chooses it (for a post or a profile theme).
 */
export function SongList({
  movieId,
  selected,
  onPick,
  max = 40,
  className,
}: {
  movieId: string;
  selected?: string | null;
  onPick?: (s: SoundtrackSong) => void;
  max?: number;
  className?: string;
}) {
  const [songs, setSongs] = useState<SoundtrackSong[] | null>(null);
  useEffect(() => {
    let live = true;
    soundtrackSongsAction(movieId).then((r) => live && setSongs(r.songs));
    return () => {
      live = false;
    };
  }, [movieId]);

  if (songs === null) return <p className={cn("text-xs text-muted-foreground", className)}>Loading the songs…</p>;
  if (!songs.length) return <p className={cn("text-xs text-muted-foreground", className)}>Apple Music doesn&apos;t have the individual songs for this one.</p>;
  const current = selected ?? songs[0].preview;
  return (
    <ul className={cn("max-h-72 space-y-1 overflow-y-auto pr-1", className)}>
      {songs.slice(0, max).map((s, i) => {
        const on = !!onPick && s.preview === current;
        return (
          <li key={s.id} className={cn("flex items-center gap-2 rounded-lg px-1.5 py-1", on ? "bg-primary/15 ring-1 ring-primary/40" : "hover:bg-white/5")}>
            <SoundtrackPlayer src={s.preview} size="sm" />
            <button type="button" disabled={!onPick} onClick={() => onPick?.(s)} className="min-w-0 flex-1 text-left disabled:cursor-default">
              <p className="truncate text-sm">
                {s.name} {i === 0 && <span className="ml-1 rounded bg-white/10 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Main</span>}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">{s.artist}</p>
            </button>
            {onPick && (
              <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-white/25")}>
                {on && <Check className="size-3" />}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
