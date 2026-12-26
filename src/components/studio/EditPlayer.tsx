"use client";

import { segThumb } from "@/components/studio/thumb";
import { useCallback, useEffect, useRef, useState } from "react";
import { claimSound, useOffscreenPause } from "@/components/media/bus";
import { Music2, Pause, Play } from "lucide-react";
import { EditEngine, editLength } from "@/components/studio/engine";
import { FullscreenButton, useFullscreen } from "@/components/media/fullscreen";
import { cn } from "@/lib/utils";
import type { EditData } from "@/services/studio.service";

/** An edit in the feed: tap to play the cut with its music and voiceover; loops until paused. */
export function EditPlayer({ edit }: { edit: EditData }) {
  const host = useRef<HTMLDivElement | null>(null);
  const engine = useRef<EditEngine | null>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const total = editLength(edit);
  const box = useRef<HTMLDivElement | null>(null);
  const groupId = `edit-${edit.segments.map((x) => x.key).join("-").slice(0, 60)}-${total}`;
  const pause = useCallback(() => {
    engine.current?.pause();
    setPlaying(false);
  }, []);
  useOffscreenPause(box, pause);
  const fs = useFullscreen(box);

  useEffect(() => () => engine.current?.destroy(), []);

  const toggle = async () => {
    if (!host.current) return;
    if (!playing) claimSound(pause, null, groupId);
    if (!engine.current) {
      engine.current = new EditEngine(host.current, edit, { progress: (s) => setProgress(s / total), loop: true, state: (st) => setLoading(st === "loading") });
      setStarted(true);
      setPlaying(true);
      await engine.current.play();
      return;
    }
    if (playing) {
      engine.current.pause();
      setPlaying(false);
    } else {
      await engine.current.resume();
      setPlaying(true);
    }
  };

  return (
    <div ref={box} data-sound-group={groupId} className={cn("relative aspect-video overflow-hidden bg-black [&_iframe]:pointer-events-none [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full", fs.boxClass)}>
      <div ref={host} className="absolute inset-0 isolate" />
      {(!started || loading) && edit.segments[0] && (
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={segThumb(edit.segments[0])} alt="" className="size-full object-cover" />
          {loading && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
              <span className="size-8 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
            </span>
          )}
        </div>
      )}
      {started && !playing && !loading && edit.segments[0] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={segThumb(edit.segments[0])} alt="" className="pointer-events-none absolute inset-0 size-full object-cover brightness-75" />
      )}
      <button onClick={toggle} aria-label={playing ? "Pause edit" : "Play edit"} className="absolute inset-0 flex items-center justify-center">
        {!playing && (
          <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl">
            <Play className="ml-1 size-7 fill-black" />
          </span>
        )}
        {playing && !fs.full && <Pause className="absolute right-3 top-3 size-5 text-white/70" />}
      </button>
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
        Edit · {edit.segments.length} clip{edit.segments.length === 1 ? "" : "s"} · {Math.round(total)}s
      </span>
      {edit.music && (
        <span className="pointer-events-none absolute bottom-3 left-3 right-14 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white backdrop-blur">
          <Music2 className={playing ? "size-3.5 shrink-0 animate-pulse text-primary" : "size-3.5 shrink-0"} />
          <span className="truncate">{edit.music.track.name} · {edit.music.track.artist}{edit.music.rate < 0.95 ? " (slowed)" : edit.music.rate > 1.05 ? " (sped up)" : ""}</span>
        </span>
      )}
      <FullscreenButton full={fs.full} onToggle={fs.toggle} />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/10">
        <span className="block h-full bg-primary" style={{ width: `${Math.min(100, progress * 100)}%` }} />
      </span>
    </div>
  );
}
