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

/**
 * Plays an edit: each clip in turn in one YouTube player (at its own speed), with the song and the
 * voiceover running alongside. The YouTube video is only ever shown, never downloaded.
 */
export class EditEngine {
  private player: YTPlayer | null = null;
  private ready: Promise<void> | null = null;
  private ctx: AudioContext | null = null;
  private stopMusic: (() => void) | null = null;
  private voice: HTMLAudioElement | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private index = 0;
  private currentKey: string | null = null;
  private done = 0; // seconds of output already played (finished segments)
  playing = false;

  constructor(
    private host: HTMLElement,
    private data: EditData,
    private on: { progress?: (seconds: number, total: number) => void; end?: () => void; loop?: boolean } = {}
  ) {}

  update(data: EditData) {
    this.data = data;
  }

  private async ensurePlayer() {
    if (this.ready) return this.ready;
    this.ready = loadYouTube().then(
      (YT) =>
        new Promise<void>((resolve) => {
          const el = document.createElement("div");
          this.host.innerHTML = "";
          this.host.appendChild(el);
          const first = this.data.segments[0];
          this.player = new YT.Player(el, {
            videoId: first.key,
            width: "100%",
            height: "100%",
            playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, start: Math.floor(first.start), iv_load_policy: 3 },
            events: { onReady: () => resolve() },
          });
          this.currentKey = first.key;
        })
    );
    return this.ready;
  }

  private startSegment(i: number) {
    const p = this.player;
    const s = this.data.segments[i];
    if (!p || !s) return;
    this.index = i;
    const anyP = p as unknown as { loadVideoById: (o: { videoId: string; startSeconds: number }) => void; setPlaybackRate: (r: number) => void; setVolume: (v: number) => void };
    if (this.currentKey !== s.key) {
      anyP.loadVideoById({ videoId: s.key, startSeconds: s.start });
      this.currentKey = s.key;
    } else {
      p.seekTo(s.start, true);
      p.playVideo();
    }
    anyP.setPlaybackRate(s.speed);
    if (this.data.clipVolume <= 0) p.mute();
    else {
      p.unMute();
      anyP.setVolume(Math.round(this.data.clipVolume * 100));
    }
    // YouTube can reset the speed after loading a new video; set it again shortly after.
    setTimeout(() => anyP.setPlaybackRate(s.speed), 600);
  }

  async play() {
    if (!this.data.segments.length) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    await this.ensurePlayer();
    if (!this.playing && this.timer) {
      // Resume after pause.
      this.player?.playVideo();
      this.voice?.play().catch(() => {});
      this.playing = true;
      return;
    }
    this.index = 0;
    this.done = 0;
    this.startSegment(0);
    this.stopMusic?.();
    this.stopMusic = this.data.music ? await playMusic(this.ctx, this.data.music).catch(() => null) : null;
    if (this.data.voice) {
      this.voice?.pause();
      this.voice = new Audio(this.data.voice.url);
      this.voice.volume = this.data.voice.volume;
      this.voice.play().catch(() => {});
    }
    this.playing = true;
    const total = editLength(this.data);
    this.timer = setInterval(() => {
      const p = this.player;
      const s = this.data.segments[this.index];
      if (!p || !s || !this.playing) return;
      const t = p.getCurrentTime();
      const inSeg = Math.max(0, Math.min(s.end - s.start, t - s.start)) / s.speed;
      this.on.progress?.(this.done + inSeg, total);
      if (t >= s.end - 0.05) {
        this.done += (s.end - s.start) / s.speed;
        if (this.index + 1 < this.data.segments.length) this.startSegment(this.index + 1);
        else if (this.on.loop) {
          this.stop();
          this.play();
        } else {
          this.stop();
          this.on.end?.();
        }
      }
    }, 80);
  }

  pause() {
    if (!this.playing) return;
    this.player?.pauseVideo();
    this.ctx?.suspend();
    this.voice?.pause();
    this.playing = false;
  }

  async resume() {
    if (this.playing || !this.timer) return this.play();
    await this.ctx?.resume();
    this.player?.playVideo();
    this.voice?.play().catch(() => {});
    this.playing = true;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.player?.pauseVideo();
    this.stopMusic?.();
    this.stopMusic = null;
    this.voice?.pause();
    this.playing = false;
    this.ctx?.resume();
  }

  destroy() {
    this.stop();
    this.player?.destroy();
    this.player = null;
    this.ready = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
