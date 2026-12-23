"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { claimSound, useOffscreenPause } from "@/components/media/bus";
import { Music2, Pause, Play } from "lucide-react";
import { loadYouTube, ytThumb, type YTPlayer } from "@/components/clips/youtube";
import type { ClipData } from "@/services/clip.service";

/**
 * Plays a clip: the movie's YouTube video looping between start and end (muted when there's a
 * song) with the song playing alongside. Nothing starts until it's tapped.
 */
export function ClipPlayer({ clip }: { clip: ClipData }) {
  const host = useRef<HTMLDivElement | null>(null);
  const player = useRef<YTPlayer | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  // YouTube shows its title and pause icon for the first few seconds of playback: the clip rolls
  // under our cover for that long, starting a little before the moment, then the cover lifts.
  const [warming, setWarming] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const pause = useCallback(() => {
    player.current?.pauseVideo();
    audio.current?.pause();
    setPlaying(false);
  }, []);
  useOffscreenPause(box, pause);

  useEffect(
    () => () => {
      if (loop.current) clearInterval(loop.current);
      player.current?.destroy();
    },
    []
  );

  const start = async () => {
    claimSound(pause, audio.current);
    setStarted(true);
    setPlaying(true);
    setWarming(true);
    const YT = await loadYouTube();
    if (!host.current) return;
    player.current = new YT.Player(host.current, {
      videoId: clip.video.key,
      width: "100%",
      height: "100%",
      playerVars: { autoplay: 1, controls: 0, start: Math.max(0, Math.floor(clip.start - 3)), playsinline: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, cc_load_policy: 0, disablekb: 1, fs: 0 },
      events: {
        onReady: (e) => {
          // Volume 0 rather than "muted", so YouTube doesn't switch to its muted-autoplay look.
          if (clip.track) {
            e.target.unMute();
            e.target.setVolume?.(0);
          }
          const x = e.target as unknown as { unloadModule?: (m: string) => void };
          try {
            x.unloadModule?.("captions");
          } catch {
            /* not supported */
          }
          e.target.playVideo();
          revealAt(clip.start, true);
        },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.ENDED) {
            e.target.seekTo(clip.start, true);
            e.target.playVideo();
          }
        },
      },
    });
    // Keep it inside the chosen moment.
    loop.current = setInterval(() => {
      const p = player.current;
      if (p && p.getCurrentTime() >= clip.end) p.seekTo(clip.start, true);
    }, 250);
  };

  /** Lift the cover once the video has rolled to `at` (then start the song). */
  const revealAt = (at: number, fromTop: boolean) => {
    const iv = setInterval(() => {
      const p = player.current;
      if (!p) return;
      if (p.getCurrentTime() >= at - 0.05) {
        clearInterval(iv);
        setWarming(false);
        if (clip.track && audio.current) {
          if (fromTop) audio.current.currentTime = 0;
          audio.current.play().catch(() => {});
        }
      }
    }, 50);
    setTimeout(() => clearInterval(iv), 10000);
  };

  const toggle = () => {
    if (!started) return void start();
    if (playing) {
      player.current?.pauseVideo();
      audio.current?.pause();
      setPlaying(false);
      return;
    }
    // Resume: roll back a few seconds under the cover so YouTube's overlay is gone when it shows.
    claimSound(pause, audio.current);
    const p = player.current;
    const at = Math.max(clip.start, p?.getCurrentTime() ?? clip.start);
    setWarming(true);
    p?.seekTo(Math.max(0, at - 3), true);
    p?.playVideo();
    revealAt(at, false);
    setPlaying(true);
  };

  return (
    <div ref={box} className="relative aspect-video overflow-hidden bg-black">
      <div className="absolute inset-0 isolate [&>iframe]:pointer-events-none [&>iframe]:size-full">
        <div ref={host} />
      </div>
      {(!started || warming || !playing) && (
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ytThumb(clip.video.key)} alt="" className="size-full object-cover" />
          {warming && playing && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
              <span className="size-8 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
            </span>
          )}
        </div>
      )}
      <button onClick={toggle} aria-label={playing ? "Pause clip" : "Play clip"} className="absolute inset-0 flex items-center justify-center bg-black/0 transition hover:bg-black/10">
        {(!started || !playing) && !warming && (
          <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl">
            {playing ? <Pause className="size-7 fill-black" /> : <Play className="ml-1 size-7 fill-black" />}
          </span>
        )}
      </button>
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
        {clip.end - clip.start}s clip
      </span>
      {clip.track && (
        <span className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white backdrop-blur">
          <Music2 className={playing ? "size-3.5 shrink-0 animate-pulse text-primary" : "size-3.5 shrink-0"} />
          <span className="truncate">
            {clip.track.name} · {clip.track.artist}
          </span>
        </span>
      )}
      {clip.track && <audio ref={audio} src={clip.track.audio} preload="none" loop />}
    </div>
  );
}
