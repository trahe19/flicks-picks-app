"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { claimSound, useOffscreenPause } from "@/components/media/bus";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Tap-to-play 30-second preview of a movie's soundtrack (Apple Music preview), with a progress ring.
 * Only one preview plays at a time across the page. It keeps playing when scrolled away, except in
 * a scrolling feed (`pauseOffscreen`), where the next post takes over.
 */
export function SoundtrackPlayer({ src, label, className, size = "md", pauseOffscreen = false }: { src: string; label?: string; className?: string; size?: "sm" | "md"; pauseOffscreen?: boolean }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const box = useRef<HTMLSpanElement | null>(null);
  const pause = useCallback(() => ref.current?.pause(), []);
  useOffscreenPause(box, pause, pauseOffscreen);

  useEffect(() => {
    const stopOthers = (e: Event) => {
      if (e.target !== ref.current) ref.current?.pause();
    };
    document.addEventListener("play", stopOthers, true);
    return () => document.removeEventListener("play", stopOthers, true);
  }, []);

  const toggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const a = ref.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  };

  const dim = size === "sm" ? "size-9" : "size-12";
  return (
    <span ref={box} className={cn("inline-flex items-center gap-2", className)}>
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause soundtrack preview" : "Play soundtrack preview"}
        className={cn("relative flex shrink-0 items-center justify-center rounded-full bg-white text-black shadow-lg transition hover:scale-105", dim)}
        style={{ background: `conic-gradient(var(--primary) ${progress * 360}deg, white 0deg)` }}
      >
        <span className={cn("flex items-center justify-center rounded-full bg-white", size === "sm" ? "size-7" : "size-10")}>
          {playing ? <Pause className="size-4 fill-black" /> : <Play className="ml-0.5 size-4 fill-black" />}
        </span>
      </button>
      {label && <span className="min-w-0 truncate text-xs text-white/80">{label}</span>}
      <audio
        ref={ref}
        src={src}
        preload="none"
        onPlay={() => {
          setPlaying(true);
          claimSound(pause, ref.current);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onTimeUpdate={(e) => setProgress(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
      />
    </span>
  );
}
