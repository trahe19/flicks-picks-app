"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

const btn =
  "flex size-9 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-black/80";

/** Play/pause and sound on/off, in the player's bottom-left corner (full screen goes bottom-right). */
export function PlayerControls({
  playing,
  onToggle,
  muted,
  onMute,
  className,
}: {
  playing: boolean;
  onToggle: () => void;
  muted: boolean;
  onMute: (m: boolean) => void;
  className?: string;
}) {
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className={cn("absolute bottom-3 left-3 z-30 flex gap-2", className)} onPointerDown={stop}>
      <button
        type="button"
        onClick={(e) => {
          stop(e);
          onToggle();
        }}
        aria-label={playing ? "Pause" : "Play"}
        className={btn}
      >
        {playing ? <Pause className="size-4 fill-white" /> : <Play className="ml-0.5 size-4 fill-white" />}
      </button>
      <button
        type="button"
        onClick={(e) => {
          stop(e);
          onMute(!muted);
        }}
        aria-label={muted ? "Turn sound on" : "Mute"}
        className={btn}
      >
        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </button>
    </div>
  );
}
