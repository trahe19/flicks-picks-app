"use client";

import { loadYouTube, type YTPlayer } from "@/components/clips/youtube";
import type { EditData, EditMusic } from "@/services/studio.service";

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

const decoded = new Map<string, Promise<AudioBuffer>>();
/** Fetch and decode a song once per page. */
export function decodeTrack(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  if (!decoded.has(url)) decoded.set(url, fetch(url, { mode: "cors" }).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)));
  return decoded.get(url)!;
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
    const el = new Audio(music.track.audio);
    el.loop = true;
    el.playbackRate = music.rate;
    (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false;
    el.volume = Math.min(1, Math.max(0, music.volume));
    el.currentTime = offset;
    await el.play().catch(() => {});
    return () => {
      el.pause();
      el.removeAttribute("src");
      el.load();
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

/** Silent but not "muted" (see applyAudio). */
function silence(p: YTPlayer) {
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

const YT_PLAYING = 1;
const YT_BUFFERING = 3;

interface Slot {
  wrap: HTMLDivElement;
  player: YTPlayer | null;
  ready: Promise<void>;
  /** Segment index this slot is showing or holding ready. */
  seg: number;
  /** Held paused on the segment's first frame, ready to start instantly. */
  primed: boolean;
}

/**
 * Plays an edit smoothly. Two YouTube players take turns: while one plays a clip, the other loads
 * the next clip and waits, paused, on its first frame; at the cut they swap with a quick fade, so
 * there's no loading or black screen between clips. The edit keeps its own clock (so the music,
 * voiceover and progress bar stay smooth), can pause, resume and jump anywhere.
 * The YouTube videos are only ever played in YouTube's own player, never downloaded.
 */
export class EditEngine {
  private slots: Slot[] = [];
  private active = 0;
  private ctx: AudioContext | null = null;
  private stopMusic: (() => void) | null = null;
  private voice: HTMLAudioElement | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private t = 0; // seconds into the edit
  private last = 0; // performance.now() at the previous tick
  private index = -1;
  private times: Array<{ from: number; to: number }> = [];
  private state: EngineState = "idle";
  private built: Promise<void> | null = null;
  private lastDriftCheck = 0;

  constructor(
    private host: HTMLElement,
    private data: EditData,
    private on: {
      progress?: (seconds: number, total: number) => void;
      end?: () => void;
      loop?: boolean;
      state?: (s: EngineState) => void;
      clip?: (index: number) => void;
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

  /** New edit contents (clips reordered, trimmed…): keeps the playhead where it is. */
  update(data: EditData) {
    const was = this.playing;
    this.data = data;
    this.times = segmentTimes(data);
    this.slots.forEach((s) => (s.primed = false, s.seg = -1));
    this.index = -1;
    if (this.t > this.total) this.t = this.total;
    if (was) void this.seek(this.t);
    else this.on.progress?.(this.t, this.total);
  }

  private build() {
    if (this.built) return this.built;
    this.built = loadYouTube().then(async (YT) => {
      this.host.innerHTML = "";
      const make = () =>
        new Promise<Slot>((resolve) => {
          const wrap = document.createElement("div");
          wrap.style.cssText = "position:absolute;inset:0;opacity:0;transition:opacity 120ms linear;pointer-events:none";
          const el = document.createElement("div");
          wrap.appendChild(el);
          this.host.appendChild(wrap);
          const first = this.data.segments[0];
          const slot: Slot = { wrap, player: null, ready: Promise.resolve(), seg: -1, primed: false };
          slot.ready = new Promise<void>((done) => {
            slot.player = new YT.Player(el, {
              videoId: first.key,
              width: "100%",
              height: "100%",
              playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, modestbranding: 1, cc_load_policy: 0, start: Math.floor(first.start) },
              events: {
                onReady: () => {
                  silence(slot.player!);
                  done();
                },
              },
            });
          });
          resolve(slot);
        });
      this.slots = [await make(), await make()];
      await Promise.all(this.slots.map((s) => s.ready));
    });
    return this.built;
  }

  private segAt(t: number) {
    const i = this.times.findIndex((x) => t < x.to - 0.001);
    return i === -1 ? this.times.length - 1 : i;
  }

  private applyAudio(p: YTPlayer, speed: number) {
    p.setPlaybackRate?.(speed);
    // Volume 0 instead of "muted": YouTube treats muted playback as muted autoplay and then keeps
    // its controls and captions on screen.
    p.unMute();
    p.setVolume?.(Math.round(Math.max(0, this.data.clipVolume) * 100));
    noCaptions(p);
  }

  /**
   * Load a segment into a slot and get it rolling, muted and out of sight. Keeping it playing (not
   * paused) means YouTube never puts up its paused screen (title, "More videos"), so the cut is clean.
   * `hold` pauses it on the frame instead (for showing a still while the edit is paused).
   */
  private prime(slot: Slot, i: number, offset = 0, hold = false): Promise<void> {
    const s = this.data.segments[i];
    const p = slot.player;
    if (!s || !p) return Promise.resolve();
    slot.seg = i;
    slot.primed = false;
    const at = s.start + offset * s.speed;
    silence(p);
    p.loadVideoById?.({ videoId: s.key, startSeconds: at });
    return new Promise((resolve) => {
      const started = performance.now();
      const check = setInterval(() => {
        const st = p.getPlayerState?.();
        if (slot.seg !== i) {
          clearInterval(check);
          return resolve();
        }
        if (st === YT_PLAYING || performance.now() - started > 8000) {
          clearInterval(check);
          noCaptions(p);
          if (hold) p.pauseVideo();
          p.seekTo(at, true);
          slot.primed = true;
          resolve();
        }
      }, 50);
    });
  }

  /** Show slot `k` playing segment `i` from `offset` seconds (edit time) into it. */
  private async cutTo(i: number, offset = 0) {
    const s = this.data.segments[i];
    if (!s) return;
    this.index = i;
    this.on.clip?.(i);
    const paused = this.state === "paused";
    let k = this.slots.findIndex((x) => x.seg === i && x.primed);
    if (k === -1 || offset > 0.05 || paused) {
      // Not ready (first clip, or a jump): load it, with our cover up until it plays.
      k = this.slots.findIndex((_, n) => n !== this.active);
      if (k === -1) k = 0;
      if (!paused) this.setState("loading");
      await this.prime(this.slots[k], i, offset, paused);
      if (this.index !== i) return;
    } else {
      // Ready and rolling quietly: jump it back to the clip's first frame.
      this.slots[k].player!.seekTo(s.start, true);
    }
    const slot = this.slots[k];
    const p = slot.player!;
    this.applyAudio(p, s.speed);
    if (!paused) {
      p.playVideo();
      setTimeout(() => p.setPlaybackRate?.(s.speed), 400);
    }
    // Fade in once frames are moving, then hide the other player and get the next clip ready.
    const show = () => {
      slot.wrap.style.opacity = "1";
      slot.wrap.style.zIndex = "2";
      const other = this.slots[1 - k];
      other.wrap.style.zIndex = "1";
      setTimeout(() => {
        if (this.index !== i) return;
        other.wrap.style.opacity = "0";
        other.player?.pauseVideo();
        if (i + 1 < this.data.segments.length) void this.prime(other, i + 1);
      }, 140);
    };
    if (paused) show();
    else {
      const target = s.start + offset * s.speed;
      const wait = setInterval(() => {
        const ok = p.getPlayerState?.() === YT_PLAYING && Math.abs(p.getCurrentTime() - target) < 0.6;
        if (ok || this.index !== i) {
          clearInterval(wait);
          if (this.index === i) {
            show();
            if (this.state === "loading") this.setState("playing");
          }
        }
      }, 30);
    }
    this.active = k;
  }

  private async startAudio(at: number) {
    this.stopMusic?.();
    this.stopMusic = null;
    if (this.data.music && this.ctx) {
      const m = this.data.music;
      // The song plays at its own rate: edit time t is t × rate seconds into the song.
      this.stopMusic = await playMusic(this.ctx, m, at * m.rate).catch(() => null);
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
    const slot = this.slots[this.active];
    const p = slot?.player;
    // If YouTube is buffering, hold the clock (and the music) so everything stays in sync.
    if (p?.getPlayerState?.() === YT_BUFFERING) {
      if (this.ctx?.state === "running") void this.ctx.suspend();
      this.voice?.pause();
      return;
    }
    if (this.ctx?.state === "suspended") {
      void this.ctx.resume();
      if (this.voice && this.voice.paused && this.t < (this.voice.duration || Infinity)) this.voice.play().catch(() => {});
    }
    this.t = Math.min(this.total, this.t + dt);
    this.on.progress?.(this.t, this.total);
    const seg = this.times[this.index];
    const s = this.data.segments[this.index];
    if (seg && s && p && now - this.lastDriftCheck > 600) {
      this.lastDriftCheck = now;
      const expected = s.start + (this.t - seg.from) * s.speed;
      if (Math.abs(p.getCurrentTime() - expected) > 0.45) p.seekTo(expected, true);
    }
    if (seg && this.t >= seg.to - 0.03) {
      if (this.index + 1 < this.data.segments.length) void this.cutTo(this.index + 1);
      else if (this.on.loop) void this.seek(0);
      else {
        this.pauseAll();
        this.t = this.total;
        this.setState("ended");
        this.on.end?.();
      }
    }
  };

  private pauseAll() {
    this.slots.forEach((s) => s.player?.pauseVideo());
    this.stopMusic?.();
    this.stopMusic = null;
    this.voice?.pause();
  }

  /** Play from the playhead (or from the start if it's at the end). */
  async play() {
    if (!this.data.segments.length) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    await this.build();
    if (this.state === "ended" || this.t >= this.total - 0.05) this.t = 0;
    const i = this.segAt(this.t);
    const wasPaused = this.state === "paused" && this.index === i;
    this.setState("loading");
    this.last = performance.now();
    this.timer ??= setInterval(this.tick, 40);
    if (wasPaused) {
      const p = this.slots[this.active].player!;
      const s = this.data.segments[i];
      p.seekTo(s.start + (this.t - this.times[i].from) * s.speed, true);
      this.applyAudio(p, s.speed);
      p.playVideo();
      // Keep the waiting clip rolling too, so its cut stays clean.
      const other = this.slots[1 - this.active];
      if (other?.primed && other.seg === i + 1) other.player?.playVideo();
      const wait = setInterval(() => {
        if (p.getPlayerState?.() === YT_PLAYING || this.state !== "loading") {
          clearInterval(wait);
          if (this.state === "loading") this.setState("playing");
          this.last = performance.now();
        }
      }, 30);
    } else {
      await this.cutTo(i, this.t - this.times[i].from);
      this.last = performance.now();
    }
    await this.startAudio(this.t);
  }

  async resume() {
    return this.play();
  }

  pause() {
    if (!this.playing) return;
    this.setState("paused");
    this.pauseAll();
  }

  /** Jump to `t` seconds into the edit. Keeps playing if it was playing. */
  async seek(t: number) {
    const was = this.playing;
    this.t = Math.max(0, Math.min(this.total, t));
    this.on.progress?.(this.t, this.total);
    if (!this.data.segments.length) return;
    if (was) {
      this.pauseAll();
      this.state = "paused";
      this.index = -1;
      return this.play();
    }
    // Paused: show the right frame.
    if (this.state === "ended") this.setState("paused");
    await this.build();
    const i = this.segAt(this.t);
    this.state = "paused";
    await this.cutTo(i, this.t - this.times[i].from);
    this.setState("paused");
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.pauseAll();
    this.t = 0;
    this.index = -1;
    this.setState("idle");
    void this.ctx?.resume();
  }

  destroy() {
    this.stop();
    this.slots.forEach((s) => s.player?.destroy());
    this.slots = [];
    this.built = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.voice?.pause();
    this.voice = null;
  }
}
