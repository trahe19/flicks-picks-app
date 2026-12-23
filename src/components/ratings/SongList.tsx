"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Plus } from "lucide-react";
import { soundtrackSongsAction } from "@/app/actions/ratings";
import { myThemeSongsAction, toggleThemeSongAction } from "@/app/actions/library";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { cn } from "@/lib/utils";
import type { SoundtrackSong } from "@/services/soundtrack.service";

/**
 * A movie's soundtrack songs, each with a 30-second preview. The first is the main one.
 * - `onPick`: tapping a song chooses it (one song, e.g. for a post).
 * - `added` + `onToggle`: each song gets an add/remove button (several songs, e.g. a playlist).
 * - `profileAdd`: the add buttons put songs on (or take them off) your profile soundtrack.
 */
export function SongList({
  movieId,
  selected,
  onPick,
  added,
  onToggle,
  profileAdd = false,
  max = 40,
  className,
}: {
  movieId: string;
  selected?: string | null;
  onPick?: (s: SoundtrackSong) => void;
  added?: Set<string>;
  onToggle?: (s: SoundtrackSong, on: boolean) => void;
  profileAdd?: boolean;
  max?: number;
  className?: string;
}) {
  const [songs, setSongs] = useState<SoundtrackSong[] | null>(null);
  const [mine, setMine] = useState<Set<string> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    let live = true;
    soundtrackSongsAction(movieId).then((r) => live && setSongs(r.songs));
    if (profileAdd) myThemeSongsAction().then((r) => live && r.signedIn && setMine(new Set(r.songs.map((x) => x.preview))));
    return () => {
      live = false;
    };
  }, [movieId, profileAdd]);

  if (songs === null) return <p className={cn("text-xs text-muted-foreground", className)}>Loading the songs…</p>;
  if (!songs.length) return <p className={cn("text-xs text-muted-foreground", className)}>Apple Music doesn&apos;t have the individual songs for this one.</p>;

  const toggles = profileAdd ? mine : added;
  const toggle = (s: SoundtrackSong, on: boolean) => {
    if (onToggle) return onToggle(s, on);
    if (!profileAdd || !mine) return;
    const before = mine;
    const next = new Set(mine);
    if (on) next.add(s.preview);
    else next.delete(s.preview);
    setMine(next);
    start(async () => {
      const r = await toggleThemeSongAction(movieId, s, on);
      if (r.error) {
        setMine(before);
        setMsg(r.error);
      } else setMsg(on ? `Added "${s.name}" to your profile soundtrack.` : `Removed "${s.name}".`);
    });
  };
  const current = onPick ? (selected ?? songs[0].preview) : null;

  return (
    <div className={cn("space-y-1", className)}>
      {profileAdd && mine && <p className="text-[11px] text-muted-foreground">Tap + to add songs to your profile soundtrack.</p>}
      <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
        {songs.slice(0, max).map((s, i) => {
          const on = !!onPick && s.preview === current;
          const isAdded = !!toggles?.has(s.preview);
          return (
            <li key={s.id} className={cn("flex items-center gap-2 rounded-lg px-1.5 py-1", on || isAdded ? "bg-primary/15 ring-1 ring-primary/40" : "hover:bg-white/5")}>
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
              {toggles && (
                <button
                  type="button"
                  onClick={() => toggle(s, !isAdded)}
                  aria-label={isAdded ? `Remove ${s.name}` : `Add ${s.name}`}
                  className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border transition", isAdded ? "border-primary bg-primary text-primary-foreground" : "border-white/25 hover:border-primary/60")}
                >
                  {isAdded ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {msg && <p className="text-[11px] text-muted-foreground">{msg}</p>}
    </div>
  );
}
