"use client";

import { segThumb } from "@/components/studio/thumb";
import { useCallback, useEffect, useRef, useState } from "react";
import { claimSound, useFeedAutoplay, useOffscreenPause } from "@/components/media/bus";
import { Music2, Play, Volume2, VolumeX } from "lucide-react";
import { EditEngine, clipSoundBlocked, editLength, sharedAudio } from "@/components/studio/engine";
import { CanvasEngine } from "@/components/studio/canvas-engine";
import { canCanvas } from "@/components/studio/render";
import { GiphyMark } from "@/components/studio/GiphyMark";
import { FullscreenButton, useFullscreen } from "@/components/media/fullscreen";
import { Scrubber } from "@/components/media/Scrubber";
import { PlayerControls } from "@/components/media/PlayerControls";
import { feedMuted, useFeedMuted } from "@/components/media/mute";
import { cn } from "@/lib/utils";
import type { EditData } from "@/services/studio.service";

/** Only one edit in the feed keeps its clips loading ahead at a time (the one you're looking at). */
type WarmMember = { release: () => void; playing: () => boolean; dist: () => number; ready: () => boolean };
/** Posts with a clip rolling out of sight, ready to show the instant they're in view. Two at a
 * time: the one you're on and the next, so scrolling lands on a post that's already rolling. */
const warmPool = new Set<WarmMember>();
const WARM_POOL = 2;
/** How far a post is from the middle of the screen (the closest one gets to warm up). */
const distOf = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return Math.abs(r.top + r.height / 2 - window.innerHeight / 2);
};

/**
 * An edit in the feed: plays by itself (with its music and voiceover) when it's the post most in
 * view, and loops until you pause it or scroll on. Its clips start loading out of sight about a
 * screen before you reach it. Browsers allow none of this until the first tap on the page; before
 * that, tap to play.
 */
export function EditPlayer({ edit }: { edit: EditData }) {
  return edit.rendered ? <RenderedEdit edit={edit} /> : canCanvas(edit) ? <CanvasEdit edit={edit} /> : <StitchedEdit edit={edit} />;
}

/**
 * An edit of GIPHY clips, photos and your own clips: played live on a canvas from files that load
 * ahead as you scroll toward it, so it starts the moment it's in view (no YouTube involved).
 */
function CanvasEdit({ edit }: { edit: EditData }) {
  const box = useRef<HTMLDivElement | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const engine = useRef<CanvasEngine | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused" | "ended">("idle");
  const [progress, setProgress] = useState(0);
  const [needsTap, setNeedsTap] = useState(false);
  const [muted, setMuted] = useFeedMuted();
  const total = editLength(edit);
  const fs = useFullscreen(box);
  const userPaused = useRef(false);
  const playing = state === "playing" || state === "loading";
  const giphy = edit.segments.some((x) => x.kind === "giphy");
  const credits = [...new Set(edit.segments.filter((x) => x.kind === "giphy" && x.credit).map((x) => x.credit!))].slice(0, 2);

  const make = useCallback(() => {
    if (!engine.current && host.current) {
      engine.current = new CanvasEngine(host.current, edit, { loop: true, state: setState, progress: (t) => setProgress(t / (total || 1)) });
      engine.current.setMuted(feedMuted());
    }
    return engine.current;
  }, [edit, total]);

  // Load the shots about a screen before the post comes into view.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && void make()?.preview(), { rootMargin: "150% 0px 150% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [make]);
  useEffect(() => () => engine.current?.destroy(), []);
  useEffect(() => engine.current?.setMuted(muted), [muted]);

  const pause = useCallback(() => engine.current?.pause(), []);
  useOffscreenPause(box, pause);
  const play = useCallback(async () => {
    const e = make();
    if (!e || e.playing) return;
    claimSound(pause, null, `canvas-${edit.segments[0]?.key}`);
    await e.play();
    setNeedsTap(sharedAudio().state !== "running");
  }, [make, pause, edit.segments]);
  useFeedAutoplay(
    box,
    () => {
      if (!userPaused.current) void play();
    },
    () => {
      userPaused.current = false;
      pause();
    },
  );
  const toggle = () => {
    if (playing) {
      userPaused.current = true;
      pause();
      return;
    }
    userPaused.current = false;
    void play();
  };
  const cover = edit.cover ?? (edit.segments[0] ? segThumb(edit.segments[0]) : undefined);

  return (
    <div ref={box} data-autoplay className={cn("relative aspect-video overflow-hidden bg-black", fs.boxClass)} style={fs.boxStyle}>
      <div ref={host} className="absolute inset-0" />
      {state === "idle" && cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover} alt="" className="pointer-events-none absolute inset-0 size-full object-cover" />
      )}
      <button onClick={toggle} aria-label={playing ? "Pause edit" : "Play edit"} className="absolute inset-0 flex items-center justify-center">
        {!playing && (
          <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl">
            <Play className="ml-1 size-7 fill-black" />
          </span>
        )}
        {state === "loading" && <span className="size-8 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />}
      </button>
      {needsTap && playing && edit.music && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            void sharedAudio().resume().then(() => {
              setNeedsTap(false);
              void engine.current?.seek(0);
            });
          }}
          className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20"
        >
          <VolumeX className="size-3.5" /> Tap for sound
        </button>
      )}
      {!(needsTap && playing && edit.music) && (
        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Edit · {edit.segments.length} shot{edit.segments.length === 1 ? "" : "s"} · {Math.round(total)}s
        </span>
      )}
      {giphy && (
        <span className="absolute right-3 top-3 z-10 flex flex-col items-end gap-0.5 rounded bg-black/70 px-1.5 py-1">
          <GiphyMark />
          {credits.length > 0 && <span className="text-[9px] text-white/60">{credits.join(" · ")}</span>}
        </span>
      )}
      {edit.music && (
        <span className="pointer-events-none absolute bottom-3 left-[100px] right-14 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white backdrop-blur">
          <Music2 className={playing ? "size-3.5 shrink-0 animate-pulse text-primary" : "size-3.5 shrink-0"} />
          <span className="truncate">{edit.music.track.name} · {edit.music.track.artist}{edit.music.rate < 0.95 ? " (slowed)" : edit.music.rate > 1.05 ? " (sped up)" : ""}</span>
        </span>
      )}
      <PlayerControls playing={playing} onToggle={toggle} muted={muted} onMute={setMuted} />
      <FullscreenButton full={fs.full} onToggle={fs.toggle} />
      <Scrubber
        progress={progress}
        total={total}
        onSeek={(f) => {
          setProgress(f);
          void make()?.seek(f * total);
        }}
      />
    </div>
  );
}

/**
 * A rendered edit: one video file, played like a Reel or TikTok. It loads ahead as you scroll
 * toward it, starts the moment it's the post in view, and loops. If the browser won't start it
 * with sound yet (no tap on the page so far), it plays muted with a tap-to-unmute button.
 */
function RenderedEdit({ edit }: { edit: EditData }) {
  const r = edit.rendered!;
  const box = useRef<HTMLDivElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  // Sound off: your choice for the whole feed, or this video only (the browser wouldn't allow
  // sound before a tap on the page, so it started muted).
  const [mutedAll, setFeedMuted] = useFeedMuted();
  const [forced, setForced] = useState(false);
  const muted = mutedAll || forced;
  const [progress, setProgress] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [near, setNear] = useState(false);
  const total = editLength(edit);
  const fs = useFullscreen(box);
  const userPaused = useRef(false);
  const cover = edit.cover ?? r.poster ?? (edit.segments[0] ? segThumb(edit.segments[0]) : undefined);

  const pause = useCallback(() => {
    video.current?.pause();
    setPlaying(false);
  }, []);
  useOffscreenPause(box, pause);

  const play = useCallback(async () => {
    const v = video.current;
    if (!v) return;
    claimSound(pause, v);
    setPlaying(true);
    v.muted = feedMuted();
    try {
      await v.play();
    } catch {
      // Not allowed with sound yet: play muted (tap to unmute).
      v.muted = true;
      setForced(true);
      await v.play().catch(() => setPlaying(false));
    }
  }, [pause]);
  useEffect(() => {
    if (video.current) video.current.muted = muted;
  }, [muted]);

  // Start loading about a screen before it comes into view.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "150% 0px 150% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useFeedAutoplay(
    box,
    () => {
      if (!userPaused.current) void play();
    },
    () => {
      userPaused.current = false;
      pause();
    },
  );

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (playing && !v.paused) {
      userPaused.current = true;
      pause();
      return;
    }
    userPaused.current = false;
    void play();
  };

  return (
    <div ref={box} data-autoplay className={cn("relative aspect-video overflow-hidden bg-black", fs.boxClass)} style={fs.boxStyle}>
      <video
        ref={video}
        src={r.url}
        poster={cover}
        preload={near ? "auto" : "metadata"}
        playsInline
        loop
        className="absolute inset-0 size-full object-contain"
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || total || 1))}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />
      <button onClick={toggle} aria-label={playing ? "Pause edit" : "Play edit"} className="absolute inset-0 flex items-center justify-center">
        {!playing && (
          <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl">
            <Play className="ml-1 size-7 fill-black" />
          </span>
        )}
        {playing && waiting && <span className="size-8 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />}
      </button>
      {muted && playing && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            const v = video.current;
            if (!v) return;
            v.muted = false;
            setForced(false);
            setFeedMuted(false);
          }}
          className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20"
        >
          <VolumeX className="size-3.5" /> Tap for sound
        </button>
      )}
      {!(muted && playing) && (
        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Edit · {edit.segments.length} clip{edit.segments.length === 1 ? "" : "s"} · {Math.round(total)}s
        </span>
      )}
      {edit.music && (
        <span className="pointer-events-none absolute bottom-3 left-[100px] right-14 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white backdrop-blur">
          <Music2 className={playing ? "size-3.5 shrink-0 animate-pulse text-primary" : "size-3.5 shrink-0"} />
          <span className="truncate">{edit.music.track.name} · {edit.music.track.artist}{edit.music.rate < 0.95 ? " (slowed)" : edit.music.rate > 1.05 ? " (sped up)" : ""}</span>
        </span>
      )}
      <PlayerControls
        playing={playing}
        onToggle={toggle}
        muted={muted}
        onMute={(m) => {
          setForced(false);
          setFeedMuted(m);
        }}
      />
      <FullscreenButton full={fs.full} onToggle={fs.toggle} />
      <Scrubber
        progress={progress}
        total={total}
        onSeek={(f) => {
          const v = video.current;
          if (!v) return;
          v.currentTime = f * (v.duration || total);
          setProgress(f);
        }}
      />
    </div>
  );
}

/** An edit made of YouTube clips: played live by stitching the clips together. */
function StitchedEdit({ edit }: { edit: EditData }) {
  const host = useRef<HTMLDivElement | null>(null);
  const engine = useRef<EditEngine | null>(null);
  const [soundNote, setSoundNote] = useState<null | "on" | "blocked">(null);
  const hasYouTube = edit.segments.some((x) => x.kind !== "upload" && x.kind !== "image" && x.kind !== "giphy");
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const total = editLength(edit);
  const box = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useFeedMuted();
  const groupId = `edit-${edit.segments.map((x) => x.key).join("-").slice(0, 60)}-${total}`;
  const pause = useCallback(() => {
    engine.current?.pause();
    setPlaying(false);
  }, []);
  useOffscreenPause(box, pause);
  const fs = useFullscreen(box);

  const make = useCallback(() => {
    if (!engine.current && host.current) {
      engine.current = new EditEngine(host.current, edit, {
        progress: (s) => setProgress(Math.max(0, s) / total),
        loop: true,
        smooth: true,
        state: (st) => {
          setLoading(st === "loading");
          if (st === "playing") setStarting(false);
        },
      });
      engine.current.setMuted(feedMuted());
    }
    return engine.current;
  }, [edit, total]);

  // Load the first clips ahead as the post comes up (about a screen before you reach it), so it
  // starts on real video the moment it's in view.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let near = false;
    const me = {
      playing: () => !!engine.current?.playing,
      ready: () => !!engine.current?.ready,
      dist: () => distOf(el),
      release: () => {
        if (engine.current && !engine.current.playing) {
          engine.current.destroy();
          engine.current = null;
          setStarted(false);
          setStarting(false);
        }
      },
    };
    let retry: ReturnType<typeof setTimeout> | null = null;
    const warm = () => {
      if (!near || engine.current?.playing) return;
      const ua = navigator.userActivation;
      // Before the first tap nothing may play yet, but the players can already load (that's the
      // slow part), so the post closest to the middle of the screen gets them ready now.
      if (ua && !ua.hasBeenActive) {
        const closest = [...document.querySelectorAll<HTMLElement>("[data-autoplay]")].every((o) => o === el || distOf(o) >= distOf(el));
        if (closest) void make()?.preview();
        return;
      }
      // One at a time: the post nearer the middle finishes its head start before this one starts
      // (on a slow connection two at once would make both late).
      const ahead = [...warmPool].some((m) => m !== me && !m.playing() && !m.ready() && m.dist() < me.dist());
      if (ahead) {
        if (!retry) retry = setTimeout(() => {
          retry = null;
          warm();
        }, 1000);
        return;
      }
      if (!warmPool.has(me)) {
        // Playing posts don't count against the pool; of the rest, the farthest from the middle
        // of the screen gives up its warm-up if this one is closer.
        const idle = [...warmPool].filter((m) => !m.playing());
        if (idle.length >= WARM_POOL) {
          const far = idle.sort((a, b) => b.dist() - a.dist())[0];
          if (far.dist() <= me.dist()) return;
          far.release();
          warmPool.delete(far);
        }
        warmPool.add(me);
      }
      void make()?.preview();
    };
    const io = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
        if (near) warm();
      },
      { rootMargin: "200% 0px 200% 0px" },
    );
    io.observe(el);
    // Browsers allow video only after the first tap on the page: warm up then.
    document.addEventListener("pointerdown", warm, { capture: true, passive: true });
    // As you scroll, the next post takes over the warm-up once it's the closer one.
    let last = 0;
    const onScroll = () => {
      const now = performance.now();
      if (now - last < 400) return;
      last = now;
      warm();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("pointerdown", warm, { capture: true });
      warmPool.delete(me);
      if (retry) clearTimeout(retry);
    };
  }, [make]);

  useEffect(() => () => engine.current?.destroy(), []);
  useEffect(() => engine.current?.setMuted(muted), [muted]);

  /** You paused this one yourself: it stays paused until you play it (or scroll away and back). */
  const userPaused = useRef(false);
  const play = useCallback(async () => {
    const e = make();
    if (!e || e.playing) return;
    claimSound(pause, null, groupId);
    setStarted(true);
    setPlaying(true);
    setStarting(true);
    await e.play();
  }, [make, pause, groupId]);

  // Plays by itself when it's the post most in view; stops when you scroll past.
  useFeedAutoplay(
    box,
    () => {
      if (!userPaused.current) void play();
    },
    () => {
      userPaused.current = false;
      pause();
    },
  );

  const toggle = async () => {
    if (!host.current) return;
    if (engine.current?.playing) {
      userPaused.current = true;
      pause();
      return;
    }
    userPaused.current = false;
    await play();
  };

  return (
    <div ref={box} data-autoplay data-sound-group={groupId} className={cn("relative aspect-video overflow-hidden bg-black [&_iframe]:pointer-events-none [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full", fs.boxClass)} style={fs.boxStyle}>
      <div ref={host} className="absolute inset-0 isolate" />
      {(!started || loading || starting) && edit.segments[0] && (
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={edit.cover ?? segThumb(edit.segments[0])} alt="" className="size-full object-cover" />
          {(loading || starting) && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
              <span className="size-8 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
            </span>
          )}
        </div>
      )}
      {started && !playing && !loading && edit.segments[0] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={edit.cover ?? segThumb(edit.segments[0])} alt="" className="pointer-events-none absolute inset-0 size-full object-cover brightness-75" />
      )}
      <button onClick={toggle} aria-label={playing ? "Pause edit" : "Play edit"} className="absolute inset-0 flex items-center justify-center">
        {!playing && (
          <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl">
            <Play className="ml-1 size-7 fill-black" />
          </span>
        )}
      </button>
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
        Edit · {edit.segments.length} clip{edit.segments.length === 1 ? "" : "s"} · {Math.round(total)}s
      </span>
      {edit.music && (
        <span className="pointer-events-none absolute bottom-3 left-[100px] right-14 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs text-white backdrop-blur">
          <Music2 className={playing ? "size-3.5 shrink-0 animate-pulse text-primary" : "size-3.5 shrink-0"} />
          <span className="truncate">{edit.music.track.name} · {edit.music.track.artist}{edit.music.rate < 0.95 ? " (slowed)" : edit.music.rate > 1.05 ? " (sped up)" : ""}</span>
        </span>
      )}
      {/* iPhones play YouTube clips muted; this asks for clip sound with a real tap. */}
      {playing && !muted && hasYouTube && edit.clipVolume > 0 && soundNote !== "on" && clipSoundBlocked() && (
        <button
          type="button"
          onClick={async (ev) => {
            ev.stopPropagation();
            const ok = await engine.current?.unlockClipSound();
            setSoundNote(ok ? "on" : "blocked");
          }}
          className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-black shadow-lg"
        >
          <Volume2 className="size-3.5" /> {soundNote === "blocked" ? "iPhone blocked clip sound. Try again" : "Clip sound"}
        </button>
      )}
      <PlayerControls playing={playing} onToggle={() => void toggle()} muted={muted} onMute={setMuted} />
      <FullscreenButton full={fs.full} onToggle={fs.toggle} />
      <Scrubber
        progress={progress}
        total={total}
        onSeek={(f) => {
          const e = make();
          if (!e) return;
          setProgress(f);
          void e.seek(f * total);
        }}
      />
    </div>
  );
}
