"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { claimSound, useFeedAutoplay, useOffscreenPause } from "@/components/media/bus";
import { Music2, Pause, Play } from "lucide-react";
import { loadYouTube, ytThumb, type YTPlayer } from "@/components/clips/youtube";
import type { ClipData } from "@/services/clip.service";
import { FullscreenButton, useFullscreen } from "@/components/media/fullscreen";
import { cn } from "@/lib/utils";

/**
 * Plays a clip: the movie's YouTube video looping between start and end (muted when there's a
 * song) with the song playing alongside. Plays by itself when it's the post most in view (once
 * you've tapped the page), or tap to play.
 */
/** Seconds of video that roll under the cover before it lifts (YouTube's overlay is gone by then). */
const LEAD = 5;
/** Start LEAD seconds early, or in slow motion when the clip starts too close to 0:00. */
function leadIn(at: number): { from: number; rate: number } {
  return at >= LEAD ? { from: at - LEAD, rate: 1 } : { from: Math.max(0, at - LEAD * 0.25), rate: 0.25 };
}

export function ClipPlayer({ clip }: { clip: ClipData }) {
  const host = useRef<HTMLDivElement | null>(null);
  const player = useRef<YTPlayer | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const loop = useRef<ReturnType<typeof setInterval> | null>(null);
  const rolling = useRef(false);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  // YouTube shows its title and pause icon for the first few seconds of playback: the clip rolls
  // under our cover for that long, starting a little before the moment, then the cover lifts.
  const [warming, setWarming] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const fs = useFullscreen(box);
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
      playerVars: { autoplay: 1, controls: 0, start: Math.floor(leadIn(clip.start).from), playsinline: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, cc_load_policy: 0, disablekb: 1, fs: 0 },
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
          rollTo(clip.start, true);
        },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.ENDED) rollTo(clip.start, true);
        },
      },
    });
    // Keep it inside the chosen moment.
    loop.current = setInterval(() => {
      const p = player.current;
      if (p && !rolling.current && p.getCurrentTime() >= clip.end) rollTo(clip.start, true);
    }, 250);
  };

  /**
   * Roll the video toward `at` under the cover for LEAD seconds (YouTube's title, logo and pause
   * icon fade in that time), then lift the cover. Near 0:00 there isn't room to back up, so the
   * lead-in plays in slow motion instead.
   */
  const rollTo = (at: number, fromTop: boolean) => {
    const p = player.current;
    if (!p) return;
    const plan = leadIn(at);
    rolling.current = true;
    setWarming(true);
    audio.current?.pause();
    p.setPlaybackRate?.(plan.rate);
    p.seekTo(plan.from, true);
    p.playVideo();
    let since = 0;
    const iv = setInterval(() => {
      const q = player.current;
      if (!q) return clearInterval(iv);
      if (q.getPlayerState?.() !== 1) return;
      if (!since) {
        since = performance.now();
        q.setPlaybackRate?.(plan.rate);
      }
      if (performance.now() - since < LEAD * 1000 || q.getCurrentTime() < at - 0.05) return;
      clearInterval(iv);
      q.setPlaybackRate?.(1);
      rolling.current = false;
      setWarming(false);
      if (clip.track && audio.current) {
        if (fromTop) audio.current.currentTime = 0;
        audio.current.play().catch(() => {});
      }
    }, 50);
    setTimeout(() => clearInterval(iv), 20000);
  };

  /** You paused it yourself: it stays paused until you play it (or scroll away and back). */
  const userPaused = useRef(false);
  const playNow = () => {
    if (!started) return void start();
    if (playing) return;
    claimSound(pause, audio.current);
    const p = player.current;
    rollTo(Math.max(clip.start, p?.getCurrentTime() ?? clip.start), false);
    setPlaying(true);
  };
  // Plays by itself when it's the post most in view; stops when you scroll past.
  useFeedAutoplay(
    box,
    () => {
      if (!userPaused.current) playNow();
    },
    () => {
      userPaused.current = false;
      pause();
    },
  );

  const toggle = () => {
    if (!started) {
      userPaused.current = false;
      return void start();
    }
    if (playing) {
      userPaused.current = true;
      player.current?.pauseVideo();
      audio.current?.pause();
      setPlaying(false);
      return;
    }
    userPaused.current = false;
    // Resume: roll back a few seconds under the cover so YouTube's overlay is gone when it shows.
    claimSound(pause, audio.current);
    const p = player.current;
    const at = Math.max(clip.start, p?.getCurrentTime() ?? clip.start);
    rollTo(at, false);
    setPlaying(true);
  };

  return (
    <div ref={box} data-autoplay className={cn("relative aspect-video overflow-hidden bg-black", fs.boxClass)} style={fs.boxStyle}>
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
        <span className="pointer-events-none absolute bottom-3 left-3 right-14 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white backdrop-blur">
          <Music2 className={playing ? "size-3.5 shrink-0 animate-pulse text-primary" : "size-3.5 shrink-0"} />
          <span className="truncate">
            {clip.track.name} · {clip.track.artist}
          </span>
        </span>
      )}
      <FullscreenButton full={fs.full} onToggle={fs.toggle} />
      {clip.track && <audio ref={audio} src={clip.track.audio} preload="none" loop />}
    </div>
  );
}
