"use client";

import { useEffect, useRef, useState } from "react";
import { Music2, Pause, SkipForward } from "lucide-react";
import { draftMusicAction } from "@/app/actions/recast";
import type { ClipTrack } from "@/services/clip.service";
import { cn } from "@/lib/utils";

const PREF = "draft-music-on";

/**
 * Draft-night music: big cinematic tracks under the draft, off until you turn it on (browsers only
 * play sound after a tap). Remembers your choice; credits each artist with a link.
 */
export function DraftMusic() {
  const [tracks, setTracks] = useState<ClipTrack[]>([]);
  const [i, setI] = useState(0);
  const [on, setOn] = useState(false);
  const [wanted, setWanted] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);

  // Load the playlist (shuffled) and whether you had it on last time.
  useEffect(() => {
    let live = true;
    void draftMusicAction().then((list) => {
      if (!live) return;
      const shuffled = [...list].sort(() => Math.random() - 0.5);
      setTracks(shuffled);
    });
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- your saved choice, read after mount
      setWanted(localStorage.getItem(PREF) === "1");
    } catch {}
    return () => {
      live = false;
    };
  }, []);

  const track = tracks.length ? tracks[i % tracks.length] : null;

  // If you had it on, start with your first tap anywhere (browsers need one).
  useEffect(() => {
    if (!wanted || on || !track) return;
    const start = () => {
      setOn(true);
    };
    window.addEventListener("pointerdown", start, { once: true });
    return () => window.removeEventListener("pointerdown", start);
  }, [wanted, on, track]);

  useEffect(() => {
    const a = audio.current;
    if (!a || !track) return;
    if (on) {
      a.volume = 0.35;
      void a.play().catch(() => setOn(false));
    } else a.pause();
  }, [on, track]);

  const toggle = () => {
    const next = !on;
    setOn(next);
    setWanted(next);
    try {
      localStorage.setItem(PREF, next ? "1" : "0");
    } catch {}
  };

  if (!tracks.length) return null;

  return (
    <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 z-40 flex max-w-[min(80vw,340px)] items-center gap-2 rounded-full border border-primary/30 bg-[#0d0a07]/95 p-1 pr-3 text-xs shadow-xl backdrop-blur md:bottom-6 md:left-6">
      {track && (
        <audio
          ref={audio}
          src={track.audio}
          preload="none"
          onEnded={() => setI((n) => n + 1)}
          onError={() => setI((n) => n + 1)}
        />
      )}
      <button
        type="button"
        onClick={toggle}
        aria-label={on ? "Pause draft music" : "Play draft music"}
        className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", on ? "bg-primary text-primary-foreground" : "bg-white/10 text-primary")}
      >
        {on ? <Pause className="size-4" /> : <Music2 className="size-4" />}
      </button>
      {on && track ? (
        <>
          <a href={track.share_url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:text-primary">
            <span className="block truncate font-semibold">{track.name}</span>
            <span className="block truncate text-muted-foreground">{track.artist} · {track.source === "jamendo" ? "Jamendo" : "Audius"}</span>
          </a>
          <button type="button" onClick={() => setI((n) => n + 1)} aria-label="Next track" className="shrink-0 rounded-full p-1.5 text-muted-foreground hover:text-foreground">
            <SkipForward className="size-4" />
          </button>
        </>
      ) : (
        <button type="button" onClick={toggle} className="eyebrow text-[12px] text-primary">Draft music</button>
      )}
    </div>
  );
}
