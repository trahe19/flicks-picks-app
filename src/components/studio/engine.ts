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
if (typeof navigator !== "undefined") {
  // Tell iPhones this is media playback (like a video app), so edit music still plays with the
  // ring/silent switch on silent. Safari 17+; elsewhere it's ignored.
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
  } catch {
    /* older browsers */
  }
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
  // Every tap, not just the first: iPhones suspend audio again after a call, a notification or
  // switching apps, and music stayed silent until the page was reloaded.
  document.addEventListener("pointerdown", unlock, { capture: true });
  document.addEventListener("touchend", unlock, { capture: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && shared && shared.state !== "running") void shared.resume().catch(() => {});
  });
}

/**
 * Fetch a song, retrying: song servers (Audius hands each stream to one of many storage nodes)
 * sometimes answer slowly or with an error page, which used to leave an edit silent.
 */
async function fetchSong(url: string, tries = 3): Promise<ArrayBuffer> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15_000);
    try {
      const r = await fetch(url, { mode: "cors", signal: ctl.signal });
      if (!r.ok) throw new Error(`song ${r.status}`);
      const type = r.headers.get("content-type") ?? "";
      if (type.includes("text/html") || type.includes("application/json")) throw new Error("not audio");
      return await r.arrayBuffer();
    } catch (e) {
      last = e;
      if (i < tries - 1) await new Promise((res) => setTimeout(res, 400 * (i + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw last;
}

const decoded = new Map<string, Promise<AudioBuffer>>();
/** Fetch and decode a song once per page. */
export function decodeTrack(ctx: BaseAudioContext, url: string): Promise<AudioBuffer> {
  if (!decoded.has(url)) {
    const p = fetchSong(url).then((b) => ctx.decodeAudioData(b));
    // A failure isn't remembered: the next play tries again.
    p.catch(() => {
      if (decoded.get(url) === p) decoded.delete(url);
    });
    decoded.set(url, p);
  }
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
/** Stops the song; for a plainly played song (no effects), `el` is its audio element (for mute). */
export type StopMusic = (() => void) & { el?: HTMLAudioElement; setVolume?: (v: number) => void };

export async function playMusic(ctx: AudioContext, music: EditMusic, offset = 0, out?: AudioNode): Promise<StopMusic> {
  // Wake the audio if the phone put it to sleep (a call, another app); this runs from the play tap.
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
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
    el.muted = out instanceof GainNode && out.gain.value === 0;
    // If the song server hiccups, reload it once instead of staying silent.
    let retried = false;
    el.onerror = () => {
      if (retried) return;
      retried = true;
      const at = el.currentTime;
      el.load();
      el.currentTime = at;
      void el.play().catch(() => {});
    };
    await el.play().catch(() => {});
    const stop: StopMusic = () => {
      el.pause();
      el.muted = false;
      // Keep it buffered for next time.
      plain.set(music.track.audio, el);
    };
    stop.el = el;
    return stop;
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
  master.connect(out ?? ctx.destination);
  src.start(0, offset % buffer.duration);
  const stop: StopMusic = () => {
    try {
      src.stop();
    } catch {
      /* already stopped */
    }
    master.disconnect();
  };
  stop.setVolume = (v) => (master.gain.value = Math.max(0, v));
  return stop;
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
/** Feed: how long Play waits for a clean player before starting on the clip's picture instead. */
const FEED_GRACE = 1200;
/** A warm player may roll this far (video seconds) past the frame before jumping back. */
const WARM_AFTER = 1;
/** One warm player's loop in real seconds: roll in under the overlay, then the usable stretch. */
const WARM_CYCLE = PREROLL + WARM_AFTER / 0.25;

export { CLIP_FILTERS, TEXT_COLORS } from "@/components/studio/fxframe";
import { OVERLAY_CSS, TEXT_COLORS, fxFrame } from "@/components/studio/fxframe";

/** Slowest speed YouTube plays at: used to stretch the lead-in when a clip starts near 0:00. */
const SLOW = 0.25;

const YT_PLAYING = 1;
const YT_BUFFERING = 3;

/**
 * YouTube sometimes leaves a player "unstarted" after a load or seek, and it stays there for good.
 * Keep such a player going: paused, ended or cued right away, unstarted after a few seconds (each
 * nudge restarts a load that's still under way, so not too often).
 */
const nudgedAt = new WeakMap<object, number>();
/** When the still's player was last jumped ahead (so a jump still landing isn't redone). */
const seekedAt = new WeakMap<object, number>();
function keepGoing(p: YTPlayer) {
  const st = p.getPlayerState?.();
  const now = performance.now();
  const last = nudgedAt.get(p) ?? 0;
  if (st === 2 || st === 0 || st === 5 ? now - last > 800 : st === -1 && now - last > 1500) {
    if (!last && st === -1) {
      // First sighting: give the load a moment before the first nudge.
      nudgedAt.set(p, now);
      return;
    }
    nudgedAt.set(p, now);
    start(p);
  }
}

/**
 * iPhones and iPads won't start a YouTube player with sound unless you tap the player itself, and
 * ours sit under the page. They do allow it muted, so there the clips play muted (the edit's music
 * and voiceover carry the sound). Other browsers allow sound once the page has had a tap.
 */
const mutedOnly =
  typeof navigator !== "undefined" &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
function start(p: YTPlayer) {
  if (mutedOnly) p.mute?.();
  p.playVideo();
}

/** Silent but not "muted": YouTube treats muted playback as muted autoplay and keeps its controls up. */
function silence(p: YTPlayer) {
  if (mutedOnly) return p.mute?.();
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
  private stopMusic: StopMusic | null = null;
  /** Sound off (the player's mute button): music, voiceover, sound layers and the clips' audio. */
  private muted = false;
  /** Where the music plays through, so mute can silence it. */
  private out: GainNode | null = null;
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
  /** The clip on screen is playing past its end while the next one finishes getting ready. */
  private overrun = false;
  private bufferingSince = 0;
  /** Per clip: how far past its start it was shown (see leadIn). */
  private shift = new Map<number, number>();
  private shade: HTMLDivElement | null = null;
  /** Shown instead of the video while the clip under the playhead is still getting ready. */
  private stillEl: HTMLDivElement | null = null;
  /** Playing on the still: the clock and music run while this player catches up out of sight. */
  private stillOn = false;
  /** Feed: on the clip's picture with the clock and music held until its video is on screen. */
  private holding = 0;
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

  /** A warm player is past YouTube's head start and on the frame: Play shows it instantly. */
  get ready(): boolean {
    return !!this.previewTimer && [0, 1].some((k) => this.warmClean(k));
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
    // Before the first tap, a player with sound can't start. iPhones play muted anyway, and a muted
    // player may start, so there the clip at the playhead rolls in while you scroll.
    if (!mutedOnly && navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // muted video keeps YouTube's controls up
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
        } else if (w.pending && ((st === 5 && now - (w.nudged ?? 0) > 1500) || (st === -1 && now - (w.nudged ?? 0) > 3000))) {
          // Cued but not started: nudge it. Still loading (-1): leave it be much longer, since each
          // nudge restarts the load and on a slow connection it would never get going.
          w.nudged = now;
          start(pl);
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
      if (k !== keep && (pause || keep >= 0)) {
        const sl = this.slots[k];
        if (!sl) return;
        // Out of sight first, then paused (a paused YouTube player shows its title and buttons).
        sl.wrap.style.opacity = "0";
        setTimeout(() => {
          if (sl.wrap.style.opacity === "0") sl.player?.pauseVideo();
        }, 80);
      }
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
      el.muted = this.muted;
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
    const fr = fxFrame(fx, Math.min(local, dur - 0.001), dur, this.t, this.data.beat);
    if (this.shade) this.shade.style.opacity = String(fr.dark);
    if (this.flashEl) this.flashEl.style.opacity = String(fr.white);
    for (const [k, el] of this.overlayEls) {
      const show = fr.overlays.has(k);
      el.style.display = show ? "block" : "none";
      if (show && k === "grain") el.style.backgroundPosition = `${fr.grain[0]}px ${fr.grain[1]}px`;
      if (show && k === "leak") el.style.opacity = String(fr.leak);
    }
    this.paintWords(fx, local);
    if (!active) return;
    active.style.filter = fr.filter;
    const t: string[] = [];
    if (fr.tx || fr.ty) t.push(`translate(${fr.tx.toFixed(2)}%,${fr.ty.toFixed(2)}%)`);
    if (fr.rot) t.push(`rotate(${fr.rot.toFixed(2)}deg)`);
    if (fr.scale !== 1) t.push(`scale(${fr.scale.toFixed(4)})`);
    if (fr.mirror) t.push("scaleX(-1)");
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
    // The music's level alone changing is live too (the Sound mix in the Studio).
    const noLevel = (d: EditData) => JSON.stringify(d.music ? { ...d.music, volume: 0 } : null);
    const sameMusic = noLevel(prev) === noLevel(data);
    if (sameMusic && data.music && prev.music && data.music.volume !== prev.music.volume && this.stopMusic) {
      const v = Math.min(1, Math.max(0, data.music.volume));
      if (this.stopMusic.el) this.stopMusic.el.volume = v;
      else this.stopMusic.setVolume?.(v);
    }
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
  /** Turn all sound off or back on, right away (the player's mute button). */
  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : 1;
    if (this.stopMusic?.el) this.stopMusic.el.muted = muted;
    if (this.voice) this.voice.muted = muted;
    for (const el of this.layerEls.values()) el.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes() {
    const v = this.muted ? 0 : Math.min(1, Math.max(0, this.data.clipVolume));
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
        // No fade: a YouTube player must be gone the instant it's paused, or its pause screen
        // (title, buttons) shows while it fades out. Cuts are hard cuts anyway.
        wrap.style.cssText = "position:absolute;inset:0;opacity:0;pointer-events:none";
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
      const cap = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? 4 : 6;
      // No more than this edit can use: two that keep the first clip rolling, plus one per cut to a
      // different spot, plus one for the loop back to the start (a one-clip post needs three, not six,
      // so it loads fast and leaves room for the next post).
      let cuts = 0;
      for (let j = this.runEnd(0) + 1; j < this.data.segments.length; j = this.runEnd(j) + 1) if (this.data.segments[j].kind !== "upload") cuts++;
      const n = Math.max(3, Math.min(cap, 3 + cuts));
      // The first ones come up right away; the rest once those are ready, so the page stays quick.
      this.slots = Array.from({ length: Math.min(3, n) }, make);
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
      } else {
        // Paused, cued, ended or stuck unstarted: keep it going (a pause would bring the overlay back later).
        keepGoing(p);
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
    v.el.muted = this.muted || this.data.clipVolume <= 0;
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
    this.shift.set(i, off > -4 && off < 3 ? off : 0);
    this.catching = 0;
    p.setPlaybackRate?.(s.speed);
    // (Unmuting without a tap on the player makes phones stop it: muted-only browsers stay muted.)
    if (!mutedOnly) {
      p.unMute?.();
      p.setVolume?.(this.muted ? 0 : Math.round(Math.max(0, this.data.clipVolume) * 100));
    }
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
          // The clip that just ended: free its player, once it's out of sight.
          const pl = x.player;
          setTimeout(() => {
            if (x.wrap.style.opacity === "0") pl?.pauseVideo();
          }, 80);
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
    this.holding = 0;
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
    const landAt = s.start + (this.t - this.times[i].from + (this.holding ? 0 : PREROLL)) * s.speed;
    // Held start (feed): straight to the frame at normal speed; it goes on screen the moment it's rolling.
    const from = this.holding ? Math.max(0, landAt) : Math.max(0, landAt - PREROLL * SLOW);
    silence(p);
    if (slot.key !== s.key) {
      p.loadVideoById?.({ videoId: s.key, startSeconds: from });
      slot.key = s.key;
    } else {
      p.seekTo(from, true);
      p.playVideo();
    }
    p.setPlaybackRate?.(this.holding ? s.speed : SLOW);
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
    // Held start (feed): nothing moves until the video is rolling on the right frame, then picture,
    // music and voiceover all start together.
    if (this.holding) {
      const expected = s.start + (this.t - this.times[i].from) * s.speed;
      if (pl.getPlayerState?.() !== YT_PLAYING) return keepGoing(pl);
      const off = pl.getCurrentTime() - expected;
      if (off > -1 && off < 2) {
        this.reveal(k, i, expected);
        this.hideStill();
        this.release();
      } else if (now - (seekedAt.get(pl) ?? 0) > 1500) {
        seekedAt.set(pl, now);
        pl.seekTo(Math.max(0, expected), true);
      }
      return;
    }
    if (pl.getPlayerState?.() === YT_PLAYING) {
      if (!this.stillSince) {
        // Where it should be now to land on the frame once the overlay has faded. A player that
        // started late (YouTube can sit on "unstarted" for seconds) is behind and, crawling in slow
        // motion while the edit runs at full speed, would never catch up: jump it there.
        // (Clamped at 0:00: a clip that starts at the very top can't roll in from before it.)
        const want = Math.max(0, s.start + (this.t - this.times[i].from + PREROLL) * s.speed - PREROLL * SLOW);
        if (now - (seekedAt.get(pl) ?? 0) < 1500) return; // a jump is still landing
        if (Math.abs(pl.getCurrentTime() - want) > 1) {
          seekedAt.set(pl, now);
          pl.seekTo(want, true);
          return;
        }
        this.stillSince = now;
        pl.setPlaybackRate?.(SLOW);
      }
    } else keepGoing(pl);
    if (!this.stillSince || now - this.stillSince < PREROLL * 1000 - 100) return;
    const expected = s.start + (this.t - this.times[i].from) * s.speed;
    const off = pl.getCurrentTime() - expected;
    // Close enough to the frame (it may be a touch behind if the clip starts near 0:00): show it.
    if (off > -1.5 && off < 3) {
      const held = !!this.holding;
      this.reveal(k, i, expected);
      this.hideStill();
      if (held) this.release();
    }
  }

  /** The held start is over (video on screen): the clock, music and voiceover all go now. */
  private release() {
    this.holding = 0;
    this.last = performance.now();
    this.setState("playing");
    void this.startAudio(this.t);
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
    // Editor: get the players going and start the clip now (see startWarm).
    if (!this.on.smooth) {
      this.setState("idle");
      await this.preview();
      if (run !== this.run) return;
      const w = this.previewTimer ? this.warmStart() : null;
      if (w) return this.startWarm(run, w);
      this.setState("loading");
    }
    // Start right away on the clip's picture; the video takes over in a few seconds.
    return this.startOnStill(run);
  }

  /** Start on the clip's picture (music and playhead running); its video takes over in a few seconds. */
  private async startOnStill(run: number): Promise<void> {
    if (run !== this.run) return;
    // Feed: hold the clock and music on the picture (spinner) until the video is on screen, so
    // picture and sound start together.
    if (this.on.smooth) {
      this.holding = performance.now();
      this.startStill(this.segAt(this.t));
      this.prepare(this.stillSlot);
      this.setState("loading");
      this.last = performance.now();
      this.timer ??= setInterval(this.tick, 40);
      return;
    }
    this.startStill(this.segAt(this.t));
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
    // (If clip 2 still isn't ready at its cut, clip 1 keeps rolling a moment: no need to wait long.)
    // (Clip 1 keeps rolling past its cut until clip 2 is clean, so there's nothing to wait for.)
    const extra = needNext && !this.on.smooth ? Math.max(0, PREROLL - 3 - left) * 1000 : 0;
    let k = w.k;
    // In the editor, Play starts right away (like the clip picker): if no player has rolled past
    // YouTube's head start yet, the nearest one jumps to the frame and plays now. YouTube's title
    // shows for its first few seconds, just as it does in the picker. Cuts later in the edit are
    // still rolled in out of sight, so nothing shows mid-edit. The Lobby keeps waiting for a clean
    // start (viewers never see YouTube's title there).
    const instant = !this.on.smooth;
    if (instant && !this.warmClean(k)) {
      const mine = [0, 1].filter((x) => this.slots[x]?.key === s.key);
      let c = mine.find((x) => this.warmClean(x));
      // Nearly past YouTube's head start (its pause icon and title): a short wait hides them.
      if (c === undefined) {
        const soon = mine.filter((x) => this.warm[x].since).sort((a, b) => this.warm[a].since - this.warm[b].since)[0];
        const left = soon === undefined ? Infinity : PREROLL * 1000 - (performance.now() - this.warm[soon].since);
        if (left <= 1200) {
          this.setState("loading");
          const until = performance.now() + left + 400;
          while (performance.now() < until && run === this.run) {
            await new Promise((r) => setTimeout(r, 60));
            c = mine.find((x) => this.warmClean(x));
            if (c !== undefined) break;
          }
          if (run !== this.run) return;
        }
        // Already rolling: show it as is. A seek would start YouTube's overlay over from the top;
        // left alone it's already partway gone and the clip is just under a second behind.
        if (c === undefined && soon !== undefined) c = soon;
      }
      if (c !== undefined) k = c;
      else {
        const p = this.slots[k].player!;
        p.seekTo(w.target, true);
        p.playVideo();
      }
    }
    // Never reveal a player before its head start is done: that's when YouTube's own pause button
    // and title show. When the paused preview has already rolled past it, this is instant.
    if (!instant && (!this.warmClean(k) || extra)) {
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
          } else if (performance.now() - startedAt > (this.on.smooth ? FEED_GRACE : this.warm.some((w) => w.since) ? 40000 : 15000)) {
            // (Once a player is rolling it's only a matter of seconds: don't throw that away.)
            clearInterval(iv);
            resolve(false);
          }
        }, 60);
      });
      if (!ok) {
        if (run !== this.run) return;
        this.endPreview(true);
        // Feed: don't sit on a spinner (or warm up all over again): start now on the clip's
        // picture with the music running, and cut to the video once it's past YouTube's overlay.
        if (this.on.smooth) return this.startOnStill(run);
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
      if (!this.out) {
        this.out = this.ctx.createGain();
        this.out.connect(this.ctx.destination);
      }
      this.out.gain.value = this.muted ? 0 : 1;
      this.stopMusic = await playMusic(this.ctx, m, (m.start ?? 0) + at * m.rate, this.out).catch(() => null);
    }
    if (this.data.voice) {
      if (!this.voice || this.voice.src !== this.data.voice.url) {
        this.voice?.pause();
        this.voice = new Audio(this.data.voice.url);
      }
      this.voice.volume = this.data.voice.volume;
      this.voice.muted = this.muted;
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
    if (this.holding) {
      this.last = now;
      if (this.stillOn) this.checkStill(now);
      // Never stuck for good: after a long wait, start anyway on what's there.
      if (this.holding && now - this.holding > 20000) {
        this.hideStill();
        this.release();
      }
      return;
    }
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
        // The next clip should be rolling out of sight by now. If it isn't quite ready (still
        // loading, or YouTube's start-up title could still be showing), keep the clip on screen
        // playing a moment longer rather than ever showing a picture or a stall; the next clip
        // then starts from its first frame and gives up that moment at its end, so later cuts stay
        // on the beat.
        // Never show a clip before its head start is done (YouTube's title and buttons are still
        // up), and never seek one right before showing it (that brings them back).
        const nst = next?.player?.getPlayerState?.();
        const nextPlaying = !!next && nst === YT_PLAYING;
        const ns1 = this.data.segments[i + 1];
        const off1 = nextPlaying ? next!.player!.getCurrentTime() - ns1.start : 0;
        const clean = nextPlaying && !!next!.since && now - next!.since >= (PREROLL - 0.5) * 1000 && off1 > -1.2 && off1 < 3;
        const over = this.t - seg.to;
        const curRolling = !this.stillOn && p?.getPlayerState?.() === YT_PLAYING;
        if (!clean && curRolling && over < 6) {
          // The clip on screen keeps playing a moment longer while the next one gets clean.
          this.overrun = true;
          return;
        }
        this.overrun = false;
        if (clean) {
          const ns = ns1;
          if (this.stillOn) {
            this.slots[this.stillSlot]?.player?.pauseVideo();
            const sl = this.slots[this.stillSlot];
            if (sl) {
              sl.phase = "none";
              sl.seg = -1;
            }
            this.hideStill();
          }
          // Late by `over` seconds: start it from its first frame (it gives up that time at its end).
          this.reveal(this.slots.indexOf(next!), i + 1, ns.start + Math.max(0, this.t - this.times[i + 1].from) * ns.speed);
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
        const wrapClean = !!wrap && st === YT_PLAYING && !!wrap.since && now - wrap.since >= (PREROLL - 0.5) * 1000;
        const curRolling = !this.stillOn && p?.getPlayerState?.() === YT_PLAYING;
        if (!wrapClean && wrap && curRolling && this.t - seg.to < 6) {
          // Same as any cut: keep the last clip going a moment until the first one is clean.
          this.overrun = true;
          return;
        }
        this.overrun = false;
        if (wrap && first && wrapClean) {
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
      // Hidden before pausing: our own cover shows instead of YouTube's pause screen.
      s.wrap.style.opacity = "0";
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
    // Keep the clip at the playhead warm so resuming is instant (not with the phone locked or the
    // app in the background: nobody's resuming, and it would only use data and battery).
    if (document.visibilityState !== "hidden") void this.preview();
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
