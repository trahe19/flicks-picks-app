"use client";

import { loadYouTube, type YTPlayer } from "@/components/clips/youtube";
import type { ClipFx, EditData, EditMusic } from "@/services/studio.service";

/** A reverb "room": a short burst of decaying noise, made on the fly (no files to load). */
function impulse(ctx: AudioContext, seconds = 2.8, decay = 2.5): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/**
 * One audio context for every edit on the page, switched on by the first tap (phones only let audio
 * start from a tap, so edits that start by themselves later still have sound).
 */
let shared: AudioContext | null = null;
export function sharedAudio(): AudioContext {
  shared ??= new AudioContext();
  return shared;
}
if (typeof document !== "undefined") {
  const unlock = () => {
    try {
      const c = sharedAudio();
      if (c.state === "suspended") void c.resume();
    } catch {
      /* no audio support */
    }
  };
  document.addEventListener("pointerdown", unlock, { capture: true, once: true });
  document.addEventListener("touchend", unlock, { capture: true, once: true });
}

const decoded = new Map<string, Promise<AudioBuffer>>();
/** Fetch and decode a song once per page. */
export function decodeTrack(ctx: BaseAudioContext, url: string): Promise<AudioBuffer> {
  if (!decoded.has(url)) decoded.set(url, fetch(url, { mode: "cors" }).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)));
  return decoded.get(url)!;
}

const plain = new Map<string, HTMLAudioElement>();
/**
 * Get a song ready ahead of time (decoded for effects, or buffered as a plain audio element when its
 * server doesn't allow effects), so it starts the instant the edit plays.
 */
export function warmTrack(ctx: BaseAudioContext, url: string): void {
  decodeTrack(ctx, url).catch(() => {
    decoded.delete(url);
    if (!plain.has(url)) {
      const el = new Audio();
      el.preload = "auto";
      el.src = url;
      el.load();
      plain.set(url, el);
    }
  });
}

/**
 * Plays a song through the effects (speed/pitch, bass, reverb, volume). Returns a stop function.
 * Used by the Studio's previews and by edits in the feed.
 */
export async function playMusic(ctx: AudioContext, music: EditMusic, offset = 0): Promise<() => void> {
  const buffer = await decodeTrack(ctx, music.track.audio).catch(() => null);
  if (!buffer) {
    // The song's server doesn't allow effects processing: play it plainly. Changing the rate with
    // pitch unlocked still gives the real slowed / sped-up sound; reverb and bass are skipped.
    decoded.delete(music.track.audio);
    const el = plain.get(music.track.audio) ?? new Audio(music.track.audio);
    plain.delete(music.track.audio);
    el.loop = true;
    el.playbackRate = music.rate;
    (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false;
    el.volume = Math.min(1, Math.max(0, music.volume));
    el.currentTime = offset;
    await el.play().catch(() => {});
    return () => {
      el.pause();
      // Keep it buffered for next time.
      plain.set(music.track.audio, el);
    };
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.playbackRate.value = music.rate;
  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 160;
  bass.gain.value = music.bass;
  const dry = ctx.createGain();
  dry.gain.value = 1 - music.reverb * 0.45;
  const wet = ctx.createGain();
  wet.gain.value = music.reverb * 1.1;
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx);
  const master = ctx.createGain();
  master.gain.value = music.volume;
  src.connect(bass);
  bass.connect(dry).connect(master);
  bass.connect(verb).connect(wet).connect(master);
  master.connect(ctx.destination);
  src.start(0, offset % buffer.duration);
  return () => {
    try {
      src.stop();
    } catch {
      /* already stopped */
    }
    master.disconnect();
  };
}

export const editLength = (d: Pick<EditData, "segments">) => d.segments.reduce((n, s) => n + (s.end - s.start) / s.speed, 0);

/** Where each clip sits on the edit's timeline (seconds of output). */
export function segmentTimes(d: Pick<EditData, "segments">): Array<{ from: number; to: number }> {
  let t = 0;
  return d.segments.map((s) => {
    const len = (s.end - s.start) / s.speed;
    const r = { from: t, to: t + len };
    t += len;
    return r;
  });
}

type EngineState = "idle" | "loading" | "playing" | "paused" | "ended";

/**
 * Seconds a clip plays out of sight before it's shown. YouTube shows its title, logo and a pause
 * icon for the first few seconds after a video starts, resumes or loads; by the time a clip has
 * rolled this long, they've faded and the frame on screen is clean.
 */
const PREROLL = 5;
/** A warm player may roll this far (video seconds) past the frame before jumping back. */
const WARM_AFTER = 1;
/** One warm player's loop in real seconds: roll in under the overlay, then the usable stretch. */
const WARM_CYCLE = PREROLL + WARM_AFTER / 0.25;

/** Clip filters (CapCut-style looks). */
export const CLIP_FILTERS: Record<string, string> = {
  none: "",
  bw: "grayscale(1) contrast(1.1)",
  vintage: "sepia(0.55) contrast(1.05) saturate(0.85) brightness(0.95)",
  vivid: "saturate(1.6) contrast(1.1)",
  dramatic: "contrast(1.35) saturate(0.8) brightness(0.9)",
  cool: "hue-rotate(-12deg) saturate(1.15) brightness(1.02)",
  warm: "sepia(0.25) saturate(1.3) hue-rotate(-8deg)",
  dream: "blur(1px) brightness(1.1) saturate(1.2)",
  noir: "grayscale(1) contrast(1.6) brightness(0.85)",
  blockbuster: "contrast(1.25) saturate(1.25) sepia(0.15) hue-rotate(-10deg)",
  faded: "contrast(0.8) saturate(0.7) brightness(1.12)",
  sunset: "sepia(0.4) saturate(1.6) hue-rotate(-20deg) brightness(1.05)",
  neon: "saturate(2.2) contrast(1.2) hue-rotate(15deg)",
  matrix: "sepia(0.6) hue-rotate(60deg) saturate(2) contrast(1.2) brightness(0.9)",
  cyber: "hue-rotate(200deg) saturate(1.8) contrast(1.15)",
  golden: "sepia(0.5) saturate(1.5) brightness(1.08) contrast(1.05)",
  arctic: "hue-rotate(-30deg) saturate(0.7) brightness(1.15) contrast(1.05)",
  retro: "sepia(0.35) saturate(1.4) contrast(0.9) hue-rotate(-15deg)",
  moody: "contrast(1.2) saturate(0.6) brightness(0.8) hue-rotate(-8deg)",
  pastel: "saturate(0.6) brightness(1.2) contrast(0.85)",
  infrared: "hue-rotate(180deg) saturate(1.8) contrast(1.1)",
  chrome: "grayscale(0.4) contrast(1.4) brightness(1.1) saturate(1.2)",
};
export const TEXT_COLORS: Record<string, string> = { white: "#fff", yellow: "#ffe14d", red: "#ff4d5e", cyan: "#4de8ff", pink: "#ff6ad5", lime: "#a6ff4d" };
/** How long an intro / outro move takes (seconds of edit time). */
const MOVE = 0.45;
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
/** Repeatable pseudo-random number in 0–1 for a step (glitch jumps). */
const hash = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;
const OVERLAY_CSS: Record<string, string> = {
  letterbox: "background:linear-gradient(#000 0 11%,transparent 11% 89%,#000 89%)",
  vignette: "background:radial-gradient(ellipse at center,transparent 50%,rgba(0,0,0,.78) 100%)",
  grain: `background-image:${GRAIN};mix-blend-mode:overlay;opacity:.55`,
  vhs: "background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 1px,transparent 1px 3px),linear-gradient(90deg,rgba(255,0,80,.08),rgba(0,200,255,.08));mix-blend-mode:multiply",
  glow: "background:radial-gradient(ellipse at center,rgba(255,255,255,.35),transparent 70%);mix-blend-mode:screen",
  leak: "background:linear-gradient(115deg,rgba(255,120,40,.55),transparent 40%,transparent 65%,rgba(255,60,140,.45));mix-blend-mode:screen",
  border: "box-shadow:inset 0 0 0 clamp(6px,2.2cqw,18px) #fff",
};

/** Slowest speed YouTube plays at: used to stretch the lead-in when a clip starts near 0:00. */
const SLOW = 0.25;

const YT_PLAYING = 1;
const YT_BUFFERING = 3;

/** Silent but not "muted": YouTube treats muted playback as muted autoplay and keeps its controls up. */
function silence(p: YTPlayer) {
  if (typeof p.unMute !== "function") return;
  p.unMute();
  p.setVolume?.(0);
}
/** Turn YouTube's captions off (they come on by themselves for some videos). */
function noCaptions(p: YTPlayer) {
  const x = p as unknown as { unloadModule?: (m: string) => void; setOption?: (m: string, k: string, v: unknown) => void };
  try {
    x.setOption?.("captions", "track", {});
    x.unloadModule?.("captions");
    x.unloadModule?.("cc");
  } catch {
    /* not supported */
  }
}

/** A player for your own uploaded clips (a plain video element: no YouTube anything). */
interface VSlot {
  wrap: HTMLDivElement;
  el: HTMLVideoElement;
  seg: number;
  phase: "none" | "loading" | "warm" | "shown";
}

interface Slot {
  wrap: HTMLDivElement;
  player: YTPlayer | null;
  ready: Promise<void>;
  /** Segment index this slot holds. */
  seg: number;
  /** loading: being loaded; warm: loaded and paused; rolling: playing out of sight toward its start. */
  phase: "none" | "loading" | "warm" | "rolling" | "shown";
  key: string | null;
  /** When it started playing out of sight (for setting slow motion once it's really playing). */
  since?: number;
  /** YouTube says the player is ready (before that, calling it throws). */
  ok?: boolean;
}
/** A player that can take commands now (the later ones are still being made for a moment). */
const live = (x: Slot) => !!x.ok && !!x.player;

/**
 * Plays an edit smoothly. Two YouTube players take turns: while one is on screen, the other loads
 * the next clip and, a few seconds before the cut, starts playing it out of sight from just before
 * its start point, so at the cut it's already rolling with YouTube's overlay gone. The edit keeps
 * its own clock (so music, voiceover and the playhead stay smooth), and can pause, resume and jump.
 * YouTube videos only ever play in YouTube's own player; nothing is downloaded.
 */
export class EditEngine {
  private slots: Slot[] = [];
  private active = 0;
  private vslots: VSlot[] = [];
  private vActive = 0;
  /** Which kind of player is on screen. */
  private showing: "yt" | "vid" = "yt";
  private ctx: AudioContext | null = null;
  private stopMusic: (() => void) | null = null;
  private voice: HTMLAudioElement | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private t = 0;
  private last = 0;
  private index = -1;
  private times: Array<{ from: number; to: number }> = [];
  private state: EngineState = "idle";
  private built: Promise<void> | null = null;
  private lastDriftCheck = 0;
  /** Playing faster/slower for a moment to catch the clip up with the music (instead of stopping the music). */
  private catching = 0;
  private bufferingSince = 0;
  /** Per clip: how far past its start it was shown (see leadIn). */
  private shift = new Map<number, number>();
  private shade: HTMLDivElement | null = null;
  /** Shown instead of the video while the clip under the playhead is still getting ready. */
  private stillEl: HTMLDivElement | null = null;
  /** Playing on the still: the clock and music run while this player catches up out of sight. */
  private stillOn = false;
  private stillSlot = -1;
  private stillSince = 0;
  // Paused frame preview (scrubbing): the clip plays silently in slow motion under the cover until
  // YouTube's overlay is gone, then holds on the playhead's frame.
  private previewTimer: ReturnType<typeof setInterval> | null = null;
  private previewTarget = 0;
  private previewFrom = 0;
  /** The two warm players (slots 0 and 1): when each last (re)started rolling, and their timers. */
  private warm: Array<{ since: number; pending: boolean; timer: ReturnType<typeof setTimeout> | null; nudged?: number }> = [
    { since: 0, pending: false, timer: null },
    { since: 0, pending: false, timer: null },
  ];
  private warmShown = -1;
  /** The preview has shown this frame once (later jump-backs just show the still, no "loading"). */
  private previewShown = false;
  private previewTouched = 0;

  /** Show the real frame at the playhead while paused. */
  /** Decode (or buffer) the song now so it comes in the moment playback starts. */
  private warmAudio() {
    const m = this.data.music;
    if (!m) return;
    try {
      this.ctx ??= sharedAudio();
      warmTrack(this.ctx, m.track.audio);
    } catch {
      /* no audio support */
    }
  }

  async preview() {
    this.warmAudio();
    if (this.state === "playing" || this.state === "loading") return;
    // Build the players even before there are clips, so the first one plays without that wait.
    await this.build();
    if (!this.data.segments.length) return;
    // Playback may have started while the players were being built.
    if ((this.state as EngineState) === "playing" || (this.state as EngineState) === "loading") return;
    const i = this.segAt(this.t);
    const s = this.data.segments[i];
    const span = this.times[i];
    if (!s || !span) return;
    const target = s.start + (this.t - span.from) * s.speed;
    this.previewTouched = performance.now();
    this.index = i;
    if (s.kind === "upload") {
      const v = this.vslots[0];
      if (s.url && v.el.src !== s.url) v.el.src = s.url;
      v.el.pause();
      try {
        v.el.currentTime = target;
      } catch {
        /* not loaded yet */
      }
      v.wrap.style.zIndex = "3";
      v.wrap.style.opacity = "1";
      this.vslots[1].wrap.style.opacity = "0";
      this.slots.forEach((x) => (x.wrap.style.opacity = "0"));
      v.seg = -1;
      v.phase = "none";
      this.showing = "vid";
      this.vActive = 0;
      this.paintFx();
      this.on.preview?.("on");
      return;
    }
    // Two players roll the clip silently in slow motion, from just before the frame to just past it,
    // half a cycle apart. Starting or jumping back brings YouTube's overlay up for a few seconds, so
    // at any moment at least one of them is past that and on the frame: Play shows it right away.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // muted video keeps YouTube's controls up
    if (!this.slots[0]?.player || !this.slots[1]?.player) return;
    const from = Math.max(0, target - PREROLL * SLOW);
    // Nothing rolling yet (first time, or an earlier try didn't get going) counts as moved too.
    const idle = this.warm.every((w) => !w.since && !w.pending && !w.timer);
    const moved = idle || Math.abs(target - this.previewTarget) > 0.05 || this.slots[0].key !== s.key || this.slots[1].key !== s.key;
    this.previewTarget = target;
    this.previewFrom = from;
    this.vslots.forEach((v) => (v.wrap.style.opacity = "0"));
    this.slots.forEach((x, k) => k > 1 && (x.wrap.style.opacity = "0"));
    this.showing = "yt";
    this.paintFx();
    const roll = (k: number) => {
      const sl = this.slots[k];
      const pl = sl.player!;
      silence(pl);
      if (sl.key !== s.key) {
        pl.loadVideoById?.({ videoId: s.key, startSeconds: this.previewFrom });
        sl.key = s.key;
      } else {
        pl.seekTo(this.previewFrom, true);
        pl.playVideo();
      }
      pl.setPlaybackRate?.(SLOW);
      sl.seg = -1;
      sl.phase = "none";
      this.warm[k].since = 0;
      this.warm[k].pending = true;
    };
    if (moved) {
      this.warmShown = -1;
      for (const w of this.warm) if (w.timer) clearTimeout(w.timer);
      this.slots[0].wrap.style.opacity = "0";
      this.slots[1].wrap.style.opacity = "0";
      roll(0);
      // Second one half a cycle later.
      this.warm[1].since = 0;
      this.warm[1].timer = setTimeout(() => {
        this.warm[1].timer = null;
        if (this.previewTimer) roll(1);
      }, (WARM_CYCLE / 2) * 1000);
      // The next clips load into the spare players (only the ones that are ready).
      try {
        this.prebuffer(i);
      } catch {
        /* a player went away mid-way: the cuts load as they come */
      }
    }
    this.previewTimer ??= setInterval(() => {
      const now = performance.now();
      let show = -1;
      for (const k of [0, 1]) {
        const pl = this.slots[k]?.player;
        const w = this.warm[k];
        if (!pl || w.timer) continue;
        const st = pl.getPlayerState?.();
        if (st === YT_PLAYING && w.pending) {
          w.pending = false;
          w.since = now;
          pl.setPlaybackRate?.(SLOW);
        } else if (st === 2 || st === 0) {
          roll(k); // paused or ended: start again
          continue;
        } else if ((st === 5 || st === -1) && w.pending && now - (w.nudged ?? 0) > 1500) {
          w.nudged = now;
          pl.playVideo(); // cued but not started yet: nudge it (not every tick: that restarts the load)
        }
        if (!w.since) continue;
        const pos = pl.getCurrentTime();
        if (pos > this.warmEnd()) {
          // Past the frame: jump back and roll toward it again (its overlay comes back for a bit).
          pl.seekTo(this.previewFrom, true);
          w.since = 0;
          w.pending = true;
          continue;
        }
        if (this.warmClean(k) && (show < 0 || k === this.warmShown)) show = k;
      }
      if (show >= 0) {
        this.warmShown = show;
        this.slots[show].wrap.style.zIndex = "2";
        this.slots[show].wrap.style.opacity = "1";
        this.slots[1 - show].wrap.style.opacity = "0";
        this.active = show;
      } else {
        this.slots[0].wrap.style.opacity = "0";
        this.slots[1].wrap.style.opacity = "0";
      }
      this.on.preview?.(show >= 0 ? "on" : this.previewShown ? "hold" : "loading");
      if (show >= 0) this.previewShown = true;
      // Stays warm a while so pressing play starts right away.
      if (now - this.previewTouched > 180000) this.endPreview(true);
    }, 200);
  }

  /**
   * While paused, load the next few clips into the spare players (paused at where they'll start
   * rolling), so their video is already downloaded when playback reaches them: no buffering at cuts.
   */
  private prebuffer(from: number) {
    const spare = this.slots.slice(2).filter(live);
    const next: number[] = [];
    for (let j = this.runEnd(from) + 1; j < this.data.segments.length && next.length < spare.length; j = this.runEnd(j) + 1) {
      if (this.data.segments[j].kind !== "upload") next.push(j);
    }
    next.forEach((n, k) => {
      const sl = spare[k];
      const s = this.data.segments[n];
      const pl = sl?.player;
      if (!pl || !s) return;
      const pos = Math.max(0, s.start - this.rollLead(n) * SLOW);
      silence(pl);
      if (sl.key !== s.key) {
        pl.loadVideoById?.({ videoId: s.key, startSeconds: pos });
        sl.key = s.key;
      } else pl.seekTo(pos, true);
      sl.seg = -1;
      sl.phase = "none";
      sl.wrap.style.opacity = "0";
      // Let it fetch a couple of seconds, then hold.
      setTimeout(() => {
        if (sl.phase === "none" && this.state !== "playing" && this.state !== "loading") pl.pauseVideo();
      }, 2500);
    });
  }

  /** How far past the frame a warm player may roll before jumping back. */
  private warmEnd(): number {
    return Math.max(this.previewTarget, this.previewFrom + PREROLL * SLOW) + WARM_AFTER;
  }

  /** Warm player k has rolled long enough for YouTube's overlay to be gone and is on the frame. */
  private warmClean(k: number): boolean {
    const w = this.warm[k];
    const pl = this.slots[k]?.player;
    if (!w.since || !pl || w.timer || pl.getPlayerState?.() !== YT_PLAYING) return false;
    const pos = pl.getCurrentTime();
    return performance.now() - w.since >= PREROLL * 1000 && pos >= this.previewTarget - 0.12 && pos <= this.warmEnd();
  }

  /** Stop the frame preview (pausing the hidden player if it's not about to be used). */
  private endPreview(pause: boolean, keep = -1) {
    if (this.previewTimer) clearInterval(this.previewTimer);
    this.previewTimer = null;
    for (const w of this.warm) {
      if (w.timer) clearTimeout(w.timer);
      w.timer = null;
      w.pending = false;
    }
    [0, 1].forEach((k) => {
      if (k !== keep && (pause || keep >= 0)) this.slots[k]?.player?.pauseVideo();
    });
    this.on.preview?.("off");
  }
  private words: HTMLDivElement | null = null;
  private wordsIn: HTMLSpanElement | null = null;
  private wordsKey = "";
  private overlayEls = new Map<string, HTMLDivElement>();
  /** Extra sound layers that are playing right now, by layer index. */
  private layerEls = new Map<number, HTMLAudioElement>();

  /** Start, keep in sync, or stop each sound layer for the current moment. */
  private syncLayers(hold = false) {
    const layers = this.data.layers ?? [];
    layers.forEach((l, k) => {
      const on = !hold && this.state === "playing" && this.t >= l.at && this.t < l.at + l.length;
      let el = this.layerEls.get(k);
      if (!on) {
        if (el) {
          el.pause();
          if (!hold) this.layerEls.delete(k);
        }
        return;
      }
      const want = l.start + (this.t - l.at);
      if (!el) {
        el = new Audio(l.track.audio);
        el.preload = "auto";
        this.layerEls.set(k, el);
        try {
          el.currentTime = want;
        } catch {
          /* not loaded yet */
        }
      } else if (Math.abs(el.currentTime - want) > 0.6) {
        try {
          el.currentTime = want;
        } catch {
          /* seeking not ready */
        }
      }
      el.volume = Math.min(1, Math.max(0, l.volume));
      if (el.paused) el.play().catch(() => {});
    });
    for (const [k, el] of this.layerEls) if (k >= layers.length) {
      el.pause();
      this.layerEls.delete(k);
    }
  }
  private stopLayers() {
    for (const el of this.layerEls.values()) {
      el.pause();
      el.removeAttribute("src");
    }
    this.layerEls.clear();
  }
  private flashEl: HTMLDivElement | null = null;

  /**
   * Does clip i+1 pick up exactly where clip i ends in the same video (a split)? Then it keeps
   * playing in the same player: no cut, no reload, no YouTube overlay.
   */
  private continues(i: number): boolean {
    const a = this.data.segments[i];
    const b = this.data.segments[i + 1];
    return !!a && !!b && a.key === b.key && (a.kind ?? "youtube") === (b.kind ?? "youtube") && Math.abs(b.start - a.end) < 0.35;
  }
  /** The last clip in a run of splits that starts at i. */
  private runEnd(i: number): number {
    let j = i;
    while (this.continues(j)) j++;
    return j;
  }

  /** Clip effects (fades, flash, looks, motion, transitions, overlays, text) for the moment on screen. */
  private paintFx() {
    const i = this.index;
    const s = this.data.segments[i];
    const span = this.times[i];
    const wraps = [...this.slots.map((x) => x.wrap), ...this.vslots.map((x) => x.wrap)];
    const active = this.showing === "vid" ? this.vslots[this.vActive]?.wrap : this.slots[this.active]?.wrap;
    for (const w of wraps) {
      if (w === active) continue;
      if (w.style.filter) w.style.filter = "";
      if (w.style.transform) w.style.transform = "";
    }
    const hideAll = () => {
      if (this.words) this.words.style.opacity = "0";
      if (this.shade) this.shade.style.opacity = "0";
      if (this.flashEl) this.flashEl.style.opacity = "0";
      for (const el of this.overlayEls.values()) el.style.display = "none";
    };
    if (!s || !span) return hideAll();
    const fx = s.fx ?? {};
    const local = Math.max(0, this.t - span.from);
    const dur = Math.max(0.01, span.to - span.from);
    const p = local / dur;
    // Fades.
    let dark = 0;
    if (fx.fadeIn) dark = Math.max(dark, 1 - local / fx.fadeIn);
    if (fx.fadeOut) dark = Math.max(dark, 1 - (dur - local) / fx.fadeOut);
    if (this.shade) this.shade.style.opacity = String(Math.min(1, Math.max(0, dark)));
    // Flash in, and strobe.
    let white = fx.flash && local < 0.4 ? 1 - local / 0.4 : 0;
    if (fx.strobe) white = Math.max(white, Math.floor(local * 10) % 2 ? 0 : 0.5);
    if (this.flashEl) this.flashEl.style.opacity = String(white);
    // Overlays.
    const on = new Set(fx.overlays ?? []);
    if (fx.glitch) on.add("vhs");
    for (const [k, el] of this.overlayEls) {
      const show = on.has(k);
      el.style.display = show ? "block" : "none";
      if (show && k === "grain") el.style.backgroundPosition = `${Math.floor(hash(Math.floor(this.t * 24)) * 160)}px ${Math.floor(hash(Math.floor(this.t * 24) + 7) * 160)}px`;
      if (show && k === "leak") el.style.opacity = String(0.55 + 0.35 * Math.sin(this.t * 1.7));
    }
    // Text.
    this.paintWords(fx, local);
    if (!active) return;

    // Look + fine tuning.
    const f: string[] = [];
    const look = CLIP_FILTERS[fx.filter ?? "none"];
    if (look) f.push(look);
    if (fx.bright) f.push(`brightness(${1 + fx.bright * 0.5})`);
    if (fx.contrast) f.push(`contrast(${1 + fx.contrast * 0.6})`);
    if (fx.sat) f.push(`saturate(${Math.max(0, 1 + fx.sat)})`);
    if (fx.warmth) f.push(fx.warmth > 0 ? `sepia(${fx.warmth * 0.45}) saturate(${1 + fx.warmth * 0.3})` : `hue-rotate(${fx.warmth * -18}deg) saturate(${1 - fx.warmth * 0.15})`);
    let blur = (fx.blur ?? 0) * 8;
    // Motion + transitions build one transform.
    let scale = 1;
    let tx = 0; // % of the frame
    let ty = 0;
    let rot = 0;
    let hue = 0;
    switch (fx.zoom) {
      case "in": scale = 1 + 0.18 * p; break;
      case "out": scale = 1.18 - 0.18 * p; break;
      case "panL": scale = 1.2; tx = 7 - 14 * p; break;
      case "panR": scale = 1.2; tx = -7 + 14 * p; break;
      case "panUp": scale = 1.2; ty = 7 - 14 * p; break;
      case "panDown": scale = 1.2; ty = -7 + 14 * p; break;
      case "punch": scale = local < 0.08 ? 1 : 1.06 + 0.16 * (1 - ease((local - 0.08) / 0.5)); break;
      case "pulse": scale = 1.02 + 0.05 * Math.abs(Math.sin(local * Math.PI * 2)); break;
      case "beat": {
        const b = this.data.beat;
        const period = b?.period ?? 0.5;
        const phase = ((((this.t - (b?.at ?? 0)) / period) % 1) + 1) % 1;
        scale = 1.02 + 0.09 * Math.pow(1 - phase, 3);
        break;
      }
      case "shake": scale = 1.06; tx = Math.sin(local * 53) * 1.3; ty = Math.cos(local * 47) * 1.1; break;
      case "drift": scale = 1.08 + 0.04 * p; rot = Math.sin(local * 0.9) * 1.4; tx = Math.sin(local * 0.6) * 1.5; break;
      case "tilt": scale = 1.12; rot = -3 + 6 * p; break;
    }
    const move = (kind: string | undefined, q: number, out: boolean) => {
      if (!kind || q <= 0) return;
      const dir = out ? -1 : 1;
      switch (kind) {
        case "zoom": scale *= 1 + 0.55 * q; break;
        case "blur": blur += 16 * q; break;
        case "whip": tx += 70 * q * dir; blur += 22 * q; break;
        case "slideL": tx += 100 * q * dir; break;
        case "slideR": tx -= 100 * q * dir; break;
        case "slideUp": ty += 100 * q * dir; break;
        case "spin": rot += 200 * q * dir; scale *= 1 - 0.45 * q; break;
        case "shake": tx += Math.sin(local * 90) * 5 * q; ty += Math.cos(local * 77) * 4 * q; break;
        case "glitch": {
          const r = hash(Math.floor(this.t * 30));
          tx += (r - 0.5) * 12 * q;
          hue += r > 0.5 ? 90 : -90;
          scale *= 1 + 0.08 * q;
          break;
        }
        case "pop": {
          // Small, then a little past full size, then settle.
          const x = 1 - q;
          scale *= out ? 1 - 0.4 * q : x < 0.7 ? 0.6 + 0.6 * (x / 0.7) : 1.2 - 0.2 * ((x - 0.7) / 0.3);
          break;
        }
      }
    };
    move(fx.intro, 1 - ease(local / MOVE), false);
    move(fx.outro, ease(1 - (dur - local) / MOVE), true);
    if (fx.glitch) {
      const step = Math.floor(this.t * 12);
      if (hash(step) > 0.72) {
        tx += (hash(step + 3) - 0.5) * 6;
        hue += hash(step + 5) > 0.5 ? 70 : -70;
      }
    }
    if (hue) f.push(`hue-rotate(${hue}deg)`);
    if (blur > 0.1) f.push(`blur(${blur.toFixed(1)}px)`);
    active.style.filter = f.join(" ");
    const t: string[] = [];
    if (tx || ty) t.push(`translate(${tx.toFixed(2)}%,${ty.toFixed(2)}%)`);
    if (rot) t.push(`rotate(${rot.toFixed(2)}deg)`);
    if (scale !== 1) t.push(`scale(${scale.toFixed(4)})`);
    if (fx.mirror) t.push("scaleX(-1)");
    active.style.transform = t.join(" ");
  }

  /** Words on screen: style, position and color, plus the typewriter and pop-in moves. */
  private paintWords(fx: ClipFx, local: number) {
    const box = this.words;
    const el = this.wordsIn;
    if (!box || !el) return;
    if (!fx.text) {
      box.style.opacity = "0";
      return;
    }
    const style = fx.textStyle ?? "classic";
    const color = TEXT_COLORS[fx.textColor ?? "white"] ?? "#fff";
    const key = `${style}|${fx.textPos ?? "bottom"}|${color}`;
    if (key !== this.wordsKey) {
      this.wordsKey = key;
      const pos = fx.textPos ?? (style === "subtitle" ? "bottom" : "bottom");
      box.style.top = pos === "top" ? "8%" : pos === "middle" ? "50%" : "auto";
      box.style.bottom = pos === "bottom" ? (style === "subtitle" ? "6%" : "9%") : "auto";
      box.style.transform = pos === "middle" ? "translateY(-50%)" : "";
      const base = `color:${color};font-weight:800;font-size:clamp(14px,4.2cqw,34px);line-height:1.15;display:inline;box-decoration-break:clone;-webkit-box-decoration-break:clone;font-family:inherit;letter-spacing:normal;text-transform:none;padding:0;background:none;-webkit-text-stroke:0;`;
      const extra: Record<string, string> = {
        classic: "text-shadow:0 2px 10px rgba(0,0,0,.85),0 0 2px #000;",
        outline: "text-shadow:none;-webkit-text-stroke:2px #000;paint-order:stroke fill;font-weight:900;",
        box: "text-shadow:none;background:rgba(0,0,0,.78);padding:.12em .45em;border-radius:.2em;",
        neon: `text-shadow:0 0 4px #fff,0 0 10px ${color},0 0 22px ${color},0 0 40px ${color};color:#fff;`,
        bold: "text-shadow:0 3px 0 #000,0 0 14px rgba(0,0,0,.7);font-weight:900;text-transform:uppercase;letter-spacing:.04em;font-size:clamp(18px,6cqw,52px);",
        typewriter: "text-shadow:0 2px 8px rgba(0,0,0,.9);font-family:ui-monospace,Menlo,monospace;font-weight:700;",
        pop: "text-shadow:0 3px 0 #000,0 0 12px rgba(0,0,0,.6);font-weight:900;display:inline-block;",
        subtitle: "text-shadow:none;background:rgba(0,0,0,.6);padding:.1em .4em;font-weight:600;font-size:clamp(12px,3.2cqw,26px);",
      };
      el.style.cssText = base + (extra[style] ?? extra.classic);
    }
    const shown = style === "typewriter" ? fx.text.slice(0, Math.max(1, Math.floor(local * 22))) : fx.text;
    if (el.textContent !== shown) el.textContent = shown;
    if (style === "pop") {
      const x = Math.min(1, local / 0.3);
      el.style.transform = `scale(${x < 0.7 ? 0.4 + 0.8 * (x / 0.7) : 1.2 - 0.2 * ((x - 0.7) / 0.3)})`;
    }
    box.style.opacity = "1";
  }
  private run = 0; // bumps on every play/seek/stop so stale async work bows out

  constructor(
    private host: HTMLElement,
    private data: EditData,
    private on: {
      progress?: (seconds: number, total: number) => void;
      end?: () => void;
      loop?: boolean;
      state?: (s: EngineState) => void;
      clip?: (index: number) => void;
      /** Paused frame preview while scrubbing: loading, showing the real frame, or off. */
      preview?: (s: "off" | "loading" | "hold" | "on") => void;
      /** Feed playback: rather wait a moment (spinner) for real video than start on the clips' pictures. */
      smooth?: boolean;
    } = {},
  ) {
    this.times = segmentTimes(data);
  }

  get playing() {
    return this.state === "playing" || this.state === "loading";
  }
  get time() {
    return this.t;
  }
  get total() {
    return editLength(this.data);
  }

  private setState(s: EngineState) {
    if (this.state === s) return;
    this.state = s;
    this.on.state?.(s);
  }

  update(data: EditData) {
    const prev = this.data;
    if (data.music?.track.audio !== prev.music?.track.audio) {
      this.data = { ...this.data, music: data.music };
      this.warmAudio();
    }
    // Only a volume (or the title) changed: apply it live instead of restarting playback.
    const sameMusic = JSON.stringify(prev.music ?? null) === JSON.stringify(data.music ?? null);
    // Effects don't change what plays where, so they apply live too.
    const cuts = (d: EditData) => JSON.stringify(d.segments.map((x) => [x.key, x.start, x.end, x.speed, x.url ?? ""]));
    if ((data.segments === prev.segments || cuts(data) === cuts(prev)) && sameMusic && data.voice?.url === prev.voice?.url) {
      // New or changed sound layers restart on the next tick with their new settings.
      if (JSON.stringify(prev.layers ?? []) !== JSON.stringify(data.layers ?? [])) this.stopLayers();
      this.data = data;
      this.applyVolumes();
      this.paintFx();
      return;
    }
    const was = this.playing;
    this.data = data;
    this.times = segmentTimes(data);
    this.slots.forEach((s) => {
      s.seg = -1;
      s.phase = "none";
    });
    if (this.t > this.total) this.t = this.total;
    if (was) void this.seek(this.t);
    else {
      this.index = -1;
      this.on.progress?.(this.t, this.total);
      // Warm up the clip at the playhead so play starts right away.
      void this.preview();
    }
  }

  /** Clip and voiceover volume, on whatever is playing right now. */
  private applyVolumes() {
    const v = Math.min(1, Math.max(0, this.data.clipVolume));
    if (this.showing === "yt") {
      const p = this.slots[this.active]?.player;
      if (p && this.slots[this.active].phase === "shown") p.setVolume?.(Math.round(v * 100));
    } else {
      const el = this.vslots[this.vActive]?.el;
      if (el) {
        el.volume = v;
        el.muted = v <= 0;
      }
    }
    if (this.voice && this.data.voice) this.voice.volume = this.data.voice.volume;
  }

  private build() {
    if (this.built) return this.built;
    this.built = loadYouTube().then(async (YT) => {
      this.host.innerHTML = "";
      const make = () => {
        const wrap = document.createElement("div");
        wrap.style.cssText = "position:absolute;inset:0;opacity:0;transition:opacity 120ms linear;pointer-events:none";
        const el = document.createElement("div");
        wrap.appendChild(el);
        this.host.appendChild(wrap);
        const first = this.data.segments.find((x) => x.kind !== "upload") ?? { key: "M7lc1UVf-VE", start: 0 };
        const slot: Slot = { wrap, player: null, ready: Promise.resolve(), seg: -1, phase: "none", key: first.key };
        slot.ready = new Promise<void>((done) => {
          slot.player = new YT.Player(el, {
            videoId: first.key,
            width: "100%",
            height: "100%",
            playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, modestbranding: 1, cc_load_policy: 0, start: Math.floor(first.start) },
            events: {
              onReady: () => {
                slot.ok = true;
                silence(slot.player!);
                done();
              },
            },
          });
        });
        return slot;
      };
      const makeV = (): VSlot => {
        const wrap = document.createElement("div");
        wrap.style.cssText = "position:absolute;inset:0;opacity:0;transition:opacity 120ms linear;pointer-events:none;background:#000";
        const el = document.createElement("video");
        el.playsInline = true;
        el.preload = "auto";
        el.crossOrigin = "anonymous";
        el.style.cssText = "width:100%;height:100%;object-fit:contain";
        wrap.appendChild(el);
        this.host.appendChild(wrap);
        return { wrap, el, seg: -1, phase: "none" };
      };
      this.vslots = [makeV(), makeV()];
      // Three YouTube players: the one on screen, plus the next two clips already playing silently
      // out of sight, so each cut lands on a clip that's been running (no overlay, no buffering).
      // Enough hidden players that every cut coming up in the next ~12 seconds gets its own, already
      // rolling out of sight when its turn comes (fewer on phones, which run out of memory sooner).
      const n = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? 4 : 6;
      // The first three come up right away; the rest once those are ready, so the page stays quick.
      this.slots = [make(), make(), make()];
      void Promise.all(this.slots.map((x) => x.ready)).then(() => {
        if (!this.host.isConnected || !this.slots.length) return; // closed meanwhile
        for (let k = this.slots.length; k < n; k++) this.slots.push(make());
      });
      // Effect layers over the video: black for fades, white for flashes.
      const layer = (color: string) => {
        const d = document.createElement("div");
        d.style.cssText = `position:absolute;inset:0;background:${color};opacity:0;pointer-events:none;z-index:5`;
        this.host.appendChild(d);
        return d;
      };
      // Overlays (letterbox, grain, VHS…) sit under the fades so a fade covers them too.
      for (const [k, css] of Object.entries(OVERLAY_CSS)) {
        const d = layer("transparent");
        d.style.cssText += `;${css};display:none`;
        this.overlayEls.set(k, d);
      }
      this.shade = layer("#000");
      // The clip's picture, slowly zooming, for the first moments while YouTube gets it ready.
      this.stillEl = document.createElement("div");
      this.stillEl.style.cssText = "position:absolute;inset:0;z-index:4;opacity:0;pointer-events:none;background:#000 center/cover no-repeat;transition:opacity 160ms;transform-origin:50% 50%";
      this.host.appendChild(this.stillEl);
      this.flashEl = layer("#fff");
      // Words on screen (clip text).
      const words = document.createElement("div");
      words.style.cssText =
        "position:absolute;left:6%;right:6%;bottom:9%;z-index:6;text-align:center;pointer-events:none;opacity:0;transition:opacity 150ms";
      const inner = document.createElement("span");
      words.appendChild(inner);
      this.host.style.containerType = "inline-size";
      this.host.appendChild(words);
      this.words = words;
      this.wordsIn = inner;
      await Promise.all(this.slots.map((s) => s.ready));
    });
    return this.built;
  }

  private segAt(t: number) {
    const i = this.times.findIndex((x) => t < x.to - 0.001);
    return i === -1 ? this.times.length - 1 : i;
  }

  private waitFor(p: YTPlayer, ok: () => boolean, ms: number, run: number): Promise<boolean> {
    return new Promise((resolve) => {
      const started = performance.now();
      const iv = setInterval(() => {
        if (run !== this.run) {
          clearInterval(iv);
          return resolve(false);
        }
        if (ok() || performance.now() - started > ms) {
          clearInterval(iv);
          resolve(true);
        }
      }, 40);
    });
  }

  /** Get the clip after this one ready in the right kind of player. */
  private warmNext(i: number) {
    // Splits of the clip on screen keep playing in its player; warm the next real cut instead.
    if (i > 0 && this.continues(i - 1)) i = this.runEnd(i - 1) + 1;
    const s = this.data.segments[i];
    if (!s) return;
    if (s.kind === "upload") {
      const k = this.showing === "vid" ? 1 - this.vActive : 0;
      void this.warmV(this.vslots[k], i);
    } else this.prepare();
  }

  /**
   * Keep the next two YouTube cuts playing silently, out of sight, in slow motion, each timed to
   * reach its start frame exactly at its cut. They never pause, so YouTube's title and pause icon
   * have long faded by the time they're shown, and they're already buffered.
   */
  private prepare(exclude = -1) {
    if (!this.slots.length) return;
    const upcoming: number[] = [];
    let j = this.index >= 0 ? this.runEnd(this.index) + 1 : this.segAt(this.t);
    // Every cut that's close enough to need rolling gets a player (as many as there are free).
    while (upcoming.length < this.slots.length - 1 && j < this.data.segments.length) {
      if (this.data.segments[j].kind !== "upload") upcoming.push(j);
      j = this.runEnd(j) + 1;
    }
    // Looping in the feed: the clips come back around after the last one, so roll those in too.
    const len = this.data.segments.length;
    if (this.on.loop && j >= len) {
      let w = 0;
      while (upcoming.length < this.slots.length - 1 && w < len) {
        if (this.data.segments[w].kind !== "upload") upcoming.push(len + w);
        w = this.runEnd(w) + 1;
      }
    }
    const taken = new Set<number>([this.showing === "yt" ? this.active : -1, exclude]);
    for (const n of upcoming) {
      // Not yet: it starts rolling a set time before its cut, so it never has to be corrected.
      if (this.cutAt(n) - this.t > this.rollLead(n)) continue;
      const k = this.slots.findIndex((x, idx) => live(x) && x.seg === n && !taken.has(idx) && x.phase !== "shown");
      if (k !== -1) {
        taken.add(k);
        if (this.slots[k].phase !== "rolling" && this.slots[k].phase !== "loading") this.startRoll(this.slots[k], n);
        continue;
      }
      const ok = (x: Slot, idx: number) => live(x) && !taken.has(idx) && x.phase !== "shown" && !upcoming.includes(x.seg);
      // Prefer a player that already has this video loaded (from the paused prebuffer).
      const key = this.segOf(n).key;
      let free = this.slots.findIndex((x, idx) => ok(x, idx) && x.key === key);
      if (free === -1) free = this.slots.findIndex(ok);
      if (free === -1) continue;
      taken.add(free);
      this.startRoll(this.slots[free], n);
    }
  }

  /**
   * How long before its cut a clip starts rolling: long enough for YouTube's overlay to fade
   * (PREROLL + 1s), and as long as its start allows in slow motion (up to 12s), so it can play
   * straight through to its start with no seeking (a seek brings the overlay back).
   */
  /**
   * When cut n happens on the edit's clock. Looping, n past the last clip means the next time
   * around (n = clips + 1 is the second clip after the loop), so cuts load across the loop too.
   */
  private cutAt(n: number): number {
    const len = this.data.segments.length;
    return n >= len ? this.total + (this.times[n - len]?.from ?? 0) : (this.times[n]?.from ?? 0);
  }
  private segOf(n: number) {
    const len = this.data.segments.length;
    return this.data.segments[n >= len ? n - len : n];
  }

  private rollLead(n: number) {
    const s = this.segOf(n);
    return Math.min(12, Math.max(PREROLL + 1, s.start / SLOW));
  }

  /** Where a waiting clip should be right now: its start, minus the time left until its cut in slow motion. */
  private rollPos(n: number) {
    const s = this.segOf(n);
    const at = this.cutAt(n);
    return Math.max(0, s.start - Math.max(0, at - this.t) * SLOW);
  }

  private startRoll(slot: Slot, n: number) {
    const s = this.segOf(n);
    const p = slot.player;
    if (!s || !p) return;
    silence(p);
    const pos = this.rollPos(n);
    if (slot.key !== s.key) {
      p.loadVideoById?.({ videoId: s.key, startSeconds: pos });
      slot.key = s.key;
    } else {
      p.seekTo(pos, true);
      p.playVideo();
    }
    p.setPlaybackRate?.(SLOW);
    slot.seg = n;
    slot.phase = "rolling";
    slot.since = 0;
  }

  /** Keep each waiting clip silent, slow, playing and on schedule. */
  private syncRolling() {
    for (const slot of this.slots) {
      if (slot.phase !== "rolling" || slot.seg < 0 || !live(slot)) continue;
      const p = slot.player;
      if (!p) continue;
      const st = p.getPlayerState?.();
      if (st === YT_PLAYING) {
        if (!slot.since) {
          slot.since = performance.now();
          p.setPlaybackRate?.(SLOW);
          noCaptions(p);
        }
        // Only fix big drift, and only while there's still time for the overlay to fade before the cut.
        const left = this.cutAt(slot.seg) - this.t;
        const want = this.rollPos(slot.seg);
        if (left > PREROLL + 1 && Math.abs(p.getCurrentTime() - want) > 1.5) {
          p.seekTo(want, true);
          slot.since = performance.now();
        }
      } else if (st === 2 || st === 5 || st === 0) {
        // Paused, cued or ended: keep it going (a pause would bring the overlay back later).
        p.playVideo();
      }
    }
  }

  /** Load an uploaded clip and park it on its first frame. */
  private warmV(v: VSlot, i: number, offset = 0): Promise<void> {
    const s = this.data.segments[i];
    if (!s?.url) return Promise.resolve();
    v.seg = i;
    v.phase = "loading";
    if (v.el.src !== s.url) v.el.src = s.url;
    v.el.pause();
    const at = s.start + offset * s.speed;
    return new Promise((resolve) => {
      const ready = () => {
        v.el.removeEventListener("seeked", ready);
        v.el.removeEventListener("loadeddata", seek);
        if (v.seg === i) v.phase = "warm";
        resolve();
      };
      const seek = () => {
        v.el.addEventListener("seeked", ready, { once: true });
        v.el.currentTime = at;
      };
      if (v.el.readyState >= 1) seek();
      else v.el.addEventListener("loadeddata", seek, { once: true });
      setTimeout(ready, 8000);
    });
  }

  private revealV(k: number, i: number) {
    const v = this.vslots[k];
    const s = this.data.segments[i];
    v.el.playbackRate = s.speed;
    v.el.volume = Math.min(1, Math.max(0, this.data.clipVolume));
    v.el.muted = this.data.clipVolume <= 0;
    v.wrap.style.zIndex = "3";
    v.wrap.style.opacity = "1";
    v.phase = "shown";
    const prevKind = this.showing;
    const prevYt = this.slots[this.active];
    const prevV = this.vslots[1 - k];
    this.showing = "vid";
    this.vActive = k;
    this.index = i;
    this.on.clip?.(i);
    this.paintFx();
    setTimeout(() => {
      if (this.index !== i) return;
      if (prevKind === "yt" && prevYt) {
        prevYt.wrap.style.opacity = "0";
        prevYt.player?.pauseVideo();
        prevYt.phase = "none";
      }
      prevV.wrap.style.opacity = "0";
      prevV.wrap.style.zIndex = "1";
      prevV.el.pause();
      if (prevV.phase === "shown") prevV.phase = "none";
      this.warmNext(i + 1);
    }, 140);
  }

  /** Put a slot on screen and the others away. */
  private reveal(k: number, i: number, expectedAt?: number) {
    const slot = this.slots[k];
    const s = this.data.segments[i];
    const p = slot.player!;
    // A slow-motion lead-in can land a moment past the clip's start; keep that offset instead of
    // seeking back (a seek would bring YouTube's overlay back).
    const off = expectedAt === undefined ? 0 : p.getCurrentTime() - expectedAt;
    this.shift.set(i, off > -1.2 && off < 3 ? off : 0);
    this.catching = 0;
    p.setPlaybackRate?.(s.speed);
    p.unMute();
    p.setVolume?.(Math.round(Math.max(0, this.data.clipVolume) * 100));
    noCaptions(p);
    slot.wrap.style.zIndex = "2";
    slot.wrap.style.opacity = "1";
    slot.phase = "shown";
    slot.seg = i;
    this.slots.forEach((x) => x !== slot && (x.wrap.style.zIndex = "1"));
    const fromVid = this.showing === "vid";
    this.showing = "yt";
    this.active = k;
    this.index = i;
    this.on.clip?.(i);
    this.paintFx();
    setTimeout(() => {
      if (this.index !== i) return;
      for (const x of this.slots) {
        if (x === slot) continue;
        x.wrap.style.opacity = "0";
        if (x.phase === "shown") {
          // The clip that just ended: free its player.
          x.player?.pauseVideo();
          x.phase = "none";
          x.seg = -1;
        }
      }
      if (fromVid)
        this.vslots.forEach((v) => {
          v.wrap.style.opacity = "0";
          v.el.pause();
          if (v.phase === "shown") v.phase = "none";
        });
      this.warmNext(i + 1);
    }, 140);
  }

  /**
   * Start playing at the playhead with our cover up: the clip rolls out of sight for a few seconds
   * (so YouTube's overlay is gone), then it's shown and the clock, music and voice start.
   */
  private showStill(key: string) {
    const el = this.stillEl;
    if (!el) return;
    const hi = `https://i.ytimg.com/vi/${key}/maxresdefault.jpg`;
    const lo = `https://i.ytimg.com/vi/${key}/hqdefault.jpg`;
    el.style.backgroundImage = `url("${hi}"), url("${lo}")`;
    el.style.opacity = "1";
    el.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.08)" }], { duration: 8000, easing: "ease-out", fill: "forwards" });
  }

  private hideStill() {
    this.stillOn = false;
    this.stillSlot = -1;
    if (this.stillEl) this.stillEl.style.opacity = "0";
  }

  /**
   * Start a YouTube clip instantly: the clock and music go right away over the clip's picture, while
   * a player rolls out of sight timed to land on the right frame just as YouTube's overlay fades
   * (a few seconds). Then the video takes over in place. No spinner, no waiting.
   */
  private startStill(i: number) {
    const s = this.data.segments[i];
    if (!s || s.kind === "upload") return;
    this.showStill(s.key);
    const busy = (idx: number) => this.slots[idx].phase === "rolling" && this.slots[idx].seg !== i;
    let k = this.slots.findIndex((x, idx) => live(x) && x.key === s.key && !busy(idx) && x.phase !== "shown");
    if (k === -1) k = this.slots.findIndex((x, idx) => live(x) && !busy(idx) && x.phase !== "shown");
    if (k === -1) k = this.slots.findIndex((x) => live(x) && x.phase !== "shown");
    if (k === -1) k = 0;
    // Whatever was on screen goes away (the still covers the switch).
    for (const x of this.slots) {
      if (x.phase === "shown") {
        x.player?.pauseVideo();
        x.phase = "none";
        x.seg = -1;
        x.wrap.style.opacity = "0";
      }
    }
    const slot = this.slots[k];
    const p = slot.player!;
    // Where the clip will be when the overlay has faded, minus that time in slow motion.
    const landAt = s.start + (this.t - this.times[i].from + PREROLL) * s.speed;
    const from = Math.max(0, landAt - PREROLL * SLOW);
    silence(p);
    if (slot.key !== s.key) {
      p.loadVideoById?.({ videoId: s.key, startSeconds: from });
      slot.key = s.key;
    } else {
      p.seekTo(from, true);
      p.playVideo();
    }
    p.setPlaybackRate?.(SLOW);
    slot.seg = i;
    slot.phase = "loading";
    this.showing = "yt";
    this.active = k;
    this.index = i;
    this.stillOn = true;
    this.stillSlot = k;
    this.stillSince = 0;
    this.on.clip?.(i);
  }

  /** While on the still: once its player has rolled long enough and is on the frame, show the video. */
  private checkStill(now: number) {
    const k = this.stillSlot;
    const pl = this.slots[k]?.player;
    const i = this.index;
    const s = this.data.segments[i];
    if (!pl || !s || s.kind === "upload") return;
    if (pl.getPlayerState?.() === YT_PLAYING) {
      if (!this.stillSince) {
        this.stillSince = now;
        pl.setPlaybackRate?.(SLOW);
      }
    } else if (pl.getPlayerState?.() === 2 || pl.getPlayerState?.() === 0) pl.playVideo();
    if (!this.stillSince || now - this.stillSince < PREROLL * 1000 - 100) return;
    const expected = s.start + (this.t - this.times[i].from) * s.speed;
    const off = pl.getCurrentTime() - expected;
    // Close enough to the frame (it may be a touch behind if the clip starts near 0:00): show it.
    if (off > -1.5 && off < 3) {
      this.reveal(k, i, expected);
      this.hideStill();
    }
  }

  private async startFresh(): Promise<void> {
    const run = ++this.run;
    // The paused preview already has this clip rolling out of sight: start from it instead of
    // loading it again (no wait once YouTube's overlay has faded).
    const warm = this.previewTimer ? this.warmStart() : null;
    if (warm) return this.startWarm(run, warm);
    if (this.previewTimer) this.endPreview(false);
    this.setState("loading");
    await this.build();
    if (run !== this.run) return;
    const i = this.segAt(this.t);
    const s = this.data.segments[i];
    const offset = this.t - this.times[i].from;
    if (s.kind === "upload") {
      this.on.clip?.(i);
      const vk = this.showing === "vid" ? 1 - this.vActive : 0;
      const v = this.vslots[vk];
      await this.warmV(v, i, offset);
      if (run !== this.run) return;
      v.el.playbackRate = s.speed;
      await v.el.play().catch(() => {});
      this.revealV(vk, i);
      this.setState("playing");
      this.last = performance.now();
      this.timer ??= setInterval(this.tick, 40);
      await this.startAudio(this.t);
      return;
    }
    // Feed: wait (spinner) for the clip to roll in clean rather than start on its picture.
    if (this.on.smooth) {
      this.setState("idle");
      await this.preview();
      if (run !== this.run) return;
      const w = this.previewTimer ? this.warmStart() : null;
      if (w) return this.startWarm(run, w);
      this.setState("loading");
    }
    // Start right away on the clip's picture; the video takes over in a few seconds.
    this.startStill(i);
    this.prepare(this.stillSlot);
    this.setState("playing");
    this.last = performance.now();
    this.timer ??= setInterval(this.tick, 40);
    await this.startAudio(this.t);
  }

  /** A warm player on the clip at the playhead, if the paused preview has one going. */
  private warmStart(): { i: number; target: number; k: number } | null {
    const i = this.segAt(this.t);
    const s = this.data.segments[i];
    if (!s || s.kind === "upload" || Math.abs(this.previewTarget - (s.start + (this.t - this.times[i].from) * s.speed)) > 0.05) return null;
    const ks = [0, 1].filter((k) => this.slots[k]?.key === s.key && (this.warm[k].since || this.warm[k].pending || this.warm[k].timer));
    if (!ks.length) return null;
    // The one that's clean now, else the one that will be soonest.
    const k = ks.find((x) => this.warmClean(x)) ?? ks.sort((a, b) => (this.warm[a].since || Infinity) - (this.warm[b].since || Infinity))[0];
    return { i, target: this.previewTarget, k };
  }

  private async startWarm(run: number, w: { i: number; target: number; k: number }): Promise<void> {
    const s = this.data.segments[w.i];
    const startedAt = performance.now();
    // If the cut is close, give the next clip time to roll in out of sight too.
    const left = this.times[w.i].to - this.t;
    const needNext = !this.continues(w.i) && w.i + 1 < this.data.segments.length && this.data.segments[w.i + 1].kind !== "upload";
    // (YouTube's overlay is gone in about 3–4s; PREROLL is the safe figure, so a short first clip
    // only waits for the gap that's really needed.)
    const extra = needNext ? Math.max(0, PREROLL - 1.5 - left) * 1000 : 0;
    let k = w.k;
    if (!this.warmClean(k) || extra) {
      this.setState("loading");
      // Keep both rolling until one is clean (the preview's timer keeps them looping).
      const ok = await new Promise<boolean>((resolve) => {
        const iv = setInterval(() => {
          if (run !== this.run) {
            clearInterval(iv);
            return resolve(false);
          }
          const c = [0, 1].find((x) => this.slots[x]?.key === s.key && this.warmClean(x));
          if (c !== undefined && performance.now() - startedAt >= extra) {
            k = c;
            clearInterval(iv);
            resolve(true);
          } else if (performance.now() - startedAt > 15000) {
            clearInterval(iv);
            resolve(false);
          }
        }, 60);
      });
      if (!ok) {
        if (run !== this.run) return;
        this.endPreview(true);
        return this.startFresh();
      }
    }
    this.endPreview(false, k);
    const slot = this.slots[k];
    const p = slot.player!;
    this.index = w.i;
    slot.seg = w.i;
    slot.phase = "loading";
    this.on.clip?.(w.i);
    // No seek (that would bring YouTube's overlay back): it's on the frame, a moment past it at most.
    p.setPlaybackRate?.(s.speed);
    this.reveal(k, w.i, w.target);
    this.prepare(k);
    this.setState("playing");
    this.last = performance.now();
    this.timer ??= setInterval(this.tick, 40);
    await this.startAudio(this.t);
  }

  private async startAudio(at: number) {
    this.stopMusic?.();
    this.stopMusic = null;
    if (this.data.music && this.ctx) {
      const m = this.data.music;
      this.stopMusic = await playMusic(this.ctx, m, (m.start ?? 0) + at * m.rate).catch(() => null);
    }
    if (this.data.voice) {
      if (!this.voice || this.voice.src !== this.data.voice.url) {
        this.voice?.pause();
        this.voice = new Audio(this.data.voice.url);
      }
      this.voice.volume = this.data.voice.volume;
      try {
        this.voice.currentTime = Math.min(at, this.voice.duration || at);
      } catch {
        /* not loaded yet */
      }
      if (at < (this.voice.duration || Infinity)) this.voice.play().catch(() => {});
    }
  }

  private tick = () => {
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (this.state !== "playing") return;
    const curV = this.showing === "vid" ? this.vslots[this.vActive]?.el : null;
    const slot = this.slots[this.active];
    // On the still, nothing is on screen to wait for: the clock keeps going.
    const p = this.showing === "yt" && !this.stillOn ? slot?.player : null;
    // A clip loading for a moment doesn't stop the music (that made it stutter at cuts): the clock
    // keeps going and the clip catches up after. Only a real stall (over 2.5s) pauses everything.
    const stalled = p?.getPlayerState?.() === YT_BUFFERING || (curV && curV.readyState < 3 && !curV.ended);
    if (stalled) this.bufferingSince ||= now;
    else this.bufferingSince = 0;
    if (stalled && now - this.bufferingSince > 2500) {
      if (this.ctx?.state === "running") void this.ctx.suspend();
      this.voice?.pause();
      this.syncLayers(true);
      return;
    }
    if (this.ctx?.state === "suspended") {
      void this.ctx.resume();
      if (this.voice && this.voice.paused && this.t < (this.voice.duration || Infinity)) this.voice.play().catch(() => {});
    }
    this.t = Math.min(this.total, this.t + dt);
    this.on.progress?.(this.t, this.total);
    this.syncLayers();
    if (this.stillOn) this.checkStill(now);
    const i = this.index;
    const seg = this.times[i];
    const s = this.data.segments[i];
    if (!seg || !s) return;
    if (!this.stillOn && !stalled && now - this.lastDriftCheck > (this.catching ? 200 : 600)) {
      this.lastDriftCheck = now;
      const expected = s.start + (this.shift.get(i) ?? 0) + (this.t - seg.from) * s.speed;
      if (p) {
        // Behind or ahead of the music: nudge the speed to catch up (a seek would bring YouTube's
        // overlay back). Only a big gap gets a seek.
        const gap = expected - p.getCurrentTime();
        if (Math.abs(gap) > 2.5) {
          p.seekTo(expected, true);
          this.catching = 0;
          p.setPlaybackRate?.(s.speed);
        } else if (Math.abs(gap) > 0.25) {
          const want = gap > 0 ? Math.min(2, s.speed * 1.5) : Math.max(0.25, s.speed * 0.5);
          if (this.catching !== want) {
            this.catching = want;
            p.setPlaybackRate?.(want);
          }
        } else if (this.catching && Math.abs(gap) < 0.08) {
          this.catching = 0;
          p.setPlaybackRate?.(s.speed);
        }
      }
      if (curV) {
        const gap = expected - curV.currentTime;
        if (Math.abs(gap) > 1.5) curV.currentTime = expected;
        else if (Math.abs(gap) > 0.2) curV.playbackRate = s.speed * (gap > 0 ? 1.25 : 0.8);
        else curV.playbackRate = s.speed;
      }
    }
    // A few seconds before the cut, start the next YouTube clip rolling out of sight.
    this.paintFx();
    // A split: the next clip is the same video picking up right here. Keep playing; no cut.
    if (this.t >= seg.to - 0.03 && this.continues(i)) {
      const ns = this.data.segments[i + 1];
      this.shift.set(i + 1, this.shift.get(i) ?? 0);
      this.index = i + 1;
      if (ns.speed !== s.speed) {
        if (p) p.setPlaybackRate?.(ns.speed);
        if (curV) curV.playbackRate = ns.speed;
      }
      this.on.clip?.(i + 1);
      return;
    }
    // The next cuts are already playing out of sight: keep them on schedule.
    this.prepare(this.stillOn ? this.stillSlot : -1);
    this.syncRolling();
    const ns0 = this.data.segments[i + 1];
    const next = this.slots.find((x) => x.seg === i + 1 && x.phase === "rolling");
    if (this.t >= seg.to - 0.03) {
      const nextV = this.vslots.findIndex((v) => v.seg === i + 1 && v.phase === "warm");
      if (ns0 && ns0.kind === "upload") {
        if (nextV !== -1) {
          const v = this.vslots[nextV];
          v.el.playbackRate = ns0.speed;
          void v.el.play().catch(() => {});
          this.revealV(nextV, i + 1);
        } else {
          this.pauseAll();
          this.t = seg.to;
          void this.startFresh();
        }
      } else if (i + 1 < this.data.segments.length) {
        // Playing (or just buffering a moment): switch to it. The clock waits out any buffering.
        if (next && (next.player?.getPlayerState?.() === YT_PLAYING || next.player?.getPlayerState?.() === YT_BUFFERING)) {
          const ns = this.data.segments[i + 1];
          const np = next.player;
          // Land on it as it is (a clip that starts right at 0:00 may show a moment late; seeking
          // here would bring YouTube's overlay back).
          const off = np.getCurrentTime() - ns.start;
          if (off < -1.2 || off > 3) np.seekTo(ns.start, true);
          if (this.stillOn) {
            this.slots[this.stillSlot]?.player?.pauseVideo();
            const sl = this.slots[this.stillSlot];
            if (sl) {
              sl.phase = "none";
              sl.seg = -1;
            }
            this.hideStill();
          }
          this.reveal(this.slots.indexOf(next), i + 1, ns.start);
        } else {
          // Next clip wasn't ready in time: keep going on its picture while it gets ready.
          this.t = seg.to;
          this.hideStill();
          this.startStill(i + 1);
        }
      } else if (this.on.loop) {
        // Back to the start: if the first clip has been rolling in, cut to it like any other cut.
        const wrap = this.slots.find((x) => x.seg === this.data.segments.length && x.phase === "rolling");
        const st = wrap?.player?.getPlayerState?.();
        const first = this.data.segments[0];
        if (wrap && first && (st === YT_PLAYING || st === YT_BUFFERING)) {
          if (this.stillOn) this.hideStill();
          this.t = 0;
          this.catching = 0;
          // Cuts already rolling for the next time around are now just this time around.
          const len = this.data.segments.length;
          for (const x of this.slots) if (x.seg >= len) x.seg -= len;
          this.reveal(this.slots.indexOf(wrap), 0, first.start);
          void this.startAudio(0);
        } else void this.seek(0);
      } else {
        this.pauseAll();
        this.hideStill();
        this.t = this.total;
        this.setState("ended");
        this.on.end?.();
      }
    }
  };

  private pauseAll() {
    this.vslots.forEach((v) => v.el.pause());
    this.slots.forEach((s) => {
      if (live(s)) s.player!.pauseVideo();
      if (s.phase === "rolling") s.phase = "warm";
    });
    this.stopMusic?.();
    this.stopMusic = null;
    this.voice?.pause();
    this.stopLayers();
  }

  async play() {
    if (!this.data.segments.length) return;
    this.ctx ??= sharedAudio();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    if (this.state === "ended" || this.t >= this.total - 0.05) this.t = 0;
    await this.startFresh();
  }

  async resume() {
    return this.play();
  }

  pause() {
    if (!this.playing) return;
    this.run++;
    this.hideStill();
    this.setState("paused");
    this.pauseAll();
    // Keep the clip at the playhead warm so resuming is instant.
    void this.preview();
  }

  /** Jump to `t` seconds into the edit. Keeps playing if it was playing. */
  async seek(t: number) {
    const was = this.playing;
    this.t = Math.max(0, Math.min(this.total, t));
    this.on.progress?.(this.t, this.total);
    if (!this.data.segments.length) return;
    this.on.clip?.(this.segAt(this.t));
    if (was) {
      this.pauseAll();
      return this.startFresh();
    }
    if (this.state === "ended" || this.state === "idle") this.setState("paused");
    void this.preview();
  }

  stop() {
    this.hideStill();
    this.run++;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.pauseAll();
    this.t = 0;
    this.index = -1;
    this.setState("idle");
    void this.ctx?.resume();
  }

  destroy() {
    if (this.previewTimer) this.endPreview(true);
    this.stop();
    this.stopLayers();
    this.slots.forEach((s) => s.player?.destroy());
    this.slots = [];
    this.vslots.forEach((v) => {
      v.el.pause();
      v.el.removeAttribute("src");
      v.el.load();
    });
    this.vslots = [];
    this.built = null;
    // The audio context is shared by every edit on the page: leave it open.
    this.ctx = null;
    this.voice?.pause();
    this.voice = null;
  }
}
