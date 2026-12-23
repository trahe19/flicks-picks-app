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
    if (clip.track && audio.current) {
      audio.current.currentTime = 0;
      audio.current.play().catch(() => {});
    }
    const YT = await loadYouTube();
    if (!host.current) return;
    player.current = new YT.Player(host.current, {
      videoId: clip.video.key,
      width: "100%",
      height: "100%",
      playerVars: { autoplay: 1, controls: 0, start: clip.start, end: clip.end, playsinline: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, cc_load_policy: 0, disablekb: 1, fs: 0 },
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

  const toggle = () => {
    if (!started) return void start();
    if (playing) {
      player.current?.pauseVideo();
      audio.current?.pause();
    } else {
      claimSound(pause, audio.current);
      player.current?.playVideo();
      audio.current?.play().catch(() => {});
    }
    setPlaying(!playing);
  };

  return (
    <div ref={box} className="relative aspect-video overflow-hidden bg-black">
      {!started && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ytThumb(clip.video.key)} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      <div className="absolute inset-0 [&>iframe]:size-full">
        <div ref={host} />
      </div>
      <button onClick={toggle} aria-label={playing ? "Pause clip" : "Play clip"} className="absolute inset-0 flex items-center justify-center bg-black/0 transition hover:bg-black/10">
        {(!started || !playing) && (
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
