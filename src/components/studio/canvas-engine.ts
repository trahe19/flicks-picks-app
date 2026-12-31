"use client";

/**
 * The Studio's instant player for edits made of your own clips and stills (no YouTube). It draws
 * each frame with the same Compositor the renderer records with, so the preview is exactly what gets
 * posted, and it starts and seeks immediately: every shot is a file already loaded in the page.
 */
import { decodeTrack, editLength, playMusic, segmentTimes, sharedAudio, type StopMusic, setVoiceAudible } from "@/components/studio/engine";
import { Compositor, loadShot, type Shot } from "@/components/studio/compositor";
import { RENDER_H, RENDER_W } from "@/components/studio/render";
import type { EditData } from "@/services/studio.service";

type State = "idle" | "loading" | "playing" | "paused" | "ended";

const shotKey = (s: EditData["segments"][number]) => `${s.kind}|${s.url}|${s.start}`;

export class CanvasEngine {
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private comp: Compositor;
  private times: Array<{ from: number; to: number }>;
  private total: number;
  private t = 0;
  private state: State = "idle";
  private shots: Array<Promise<Shot> | null> = [];
  private ready: Array<Shot | null> = [];
  private keys: string[] = [];
  private cleanups: Array<() => void> = [];
  private raf = 0;
  private last = 0;
  private index = -1;
  private stopMusic: StopMusic | null = null;
  /** Sound off (the player's mute button). */
  private muted = false;
  /** Where the music and sound layers play through, so mute can silence them. */
  private out: GainNode | null = null;

  /** Turn all sound off or back on, right away. */
  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : 1;
    if (this.stopMusic?.el) this.stopMusic.el.muted = muted;
    setVoiceAudible(this.stopMusic, !muted);
    if (this.voice) this.voice.muted = muted;
  }
  private layerSrcs: AudioBufferSourceNode[] = [];
  private voice: HTMLAudioElement | null = null;
  private run = 0;

  constructor(
    private host: HTMLElement,
    private data: EditData,
    private on: {
      progress?: (seconds: number, total: number) => void;
      state?: (s: State) => void;
      clip?: (index: number) => void;
      preview?: (s: "off" | "loading" | "hold" | "on") => void;
      /** Start over at the end (feed playback). */
      loop?: boolean;
    } = {},
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = RENDER_W;
    this.canvas.height = RENDER_H;
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000";
    host.appendChild(this.canvas);
    this.g = this.canvas.getContext("2d")!;
    this.comp = new Compositor(this.g, RENDER_W, RENDER_H);
    this.times = segmentTimes(data);
    this.total = editLength(data);
    this.load();
  }

  get playing() {
    return this.state === "playing" || this.state === "loading";
  }

  private setState(s: State) {
    this.state = s;
    this.on.state?.(s);
  }

  /** Load every shot (keeping the ones already loaded). */
  private load() {
    const ctx = sharedAudio();
    const nextKeys = this.data.segments.map(shotKey);
    const old = new Map(this.keys.map((k, i) => [k, { p: this.shots[i], r: this.ready[i] }]));
    this.shots = nextKeys.map((k, i) => {
      const keep = old.get(k);
      if (keep?.p) {
        old.delete(k);
        return keep.p;
      }
      const p = loadShot(this.data.segments[i], ctx, ctx.destination, this.data.clipVolume, this.cleanups);
      p.then((m) => {
        const at = this.shots.indexOf(p);
        if (at >= 0) this.ready[at] = m;
        if (this.state !== "playing") this.drawAt(this.t);
      }).catch(() => {});
      return p;
    });
    this.ready = nextKeys.map((k) => this.ready[this.keys.indexOf(k)] ?? null);
    this.keys = nextKeys;
  }

  private segAt(t: number) {
    const i = this.times.findIndex((x) => t < x.to - 0.001);
    return i === -1 ? this.times.length - 1 : i;
  }

  private videoAt(i: number): HTMLVideoElement | null {
    const m = this.ready[i];
    return m instanceof HTMLVideoElement ? m : null;
  }

  private drawAt(t: number) {
    const i = this.segAt(t);
    const m = this.ready[i];
    if (!m) {
      this.g.fillStyle = "#000";
      this.g.fillRect(0, 0, RENDER_W, RENDER_H);
      return;
    }
    this.comp.draw(this.data, this.times, i, m, Math.min(t, this.times[i]?.to ?? t));
  }

  update(data: EditData) {
    this.data = data;
    this.times = segmentTimes(data);
    this.total = editLength(data);
    if (this.t > this.total) this.t = this.total;
    this.load();
    if (this.playing) void this.seek(this.t);
    else this.drawAt(this.t);
  }

  /** Show the frame at the playhead (paused). */
  async preview() {
    await this.shots[this.segAt(this.t)]?.catch(() => null);
    const v = this.videoAt(this.segAt(this.t));
    if (v) await this.parkVideo(this.segAt(this.t), this.t);
    this.drawAt(this.t);
    this.on.preview?.("on");
  }

  private async parkVideo(i: number, t: number) {
    const v = this.videoAt(i);
    const s = this.data.segments[i];
    if (!v || !s) return;
    const at = s.start + Math.max(0, t - this.times[i].from) * s.speed;
    if (Math.abs(v.currentTime - at) < 0.04) return;
    v.currentTime = at;
    await new Promise<void>((r) => {
      const done = () => r();
      v.addEventListener("seeked", done, { once: true });
      setTimeout(done, 800);
    });
  }

  private async startAudio(t: number) {
    this.stopAudio();
    const ctx = sharedAudio();
    if (!this.out) {
      this.out = ctx.createGain();
      this.out.connect(ctx.destination);
    }
    this.out.gain.value = this.muted ? 0 : 1;
    const m = this.data.music;
    if (m) this.stopMusic = await playMusic(ctx, m, (m.start ?? 0) + t * m.rate, this.out).catch(() => null);
    for (const l of this.data.layers ?? []) {
      if (t >= l.at + l.length) continue;
      const buf = await decodeTrack(ctx, l.track.audio).catch(() => null);
      if (!buf) continue;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = l.volume;
      src.connect(gain).connect(this.out);
      const wait = Math.max(0, l.at - t);
      const into = Math.max(0, t - l.at);
      src.start(ctx.currentTime + wait, l.start + into, Math.max(0.05, Math.min(l.length - into, this.total - Math.max(t, l.at))));
      this.layerSrcs.push(src);
    }
    if (this.data.voice) {
      if (!this.voice || this.voice.src !== this.data.voice.url) this.voice = new Audio(this.data.voice.url);
      this.voice.volume = this.data.voice.volume;
      this.voice.muted = this.muted;
      try {
        this.voice.currentTime = t;
      } catch {
        /* not loaded yet */
      }
      if (t < (this.voice.duration || Infinity)) void this.voice.play().catch(() => {});
    }
  }

  private stopAudio() {
    this.stopMusic?.();
    this.stopMusic = null;
    for (const s of this.layerSrcs) {
      try {
        s.stop();
      } catch {
        /* done */
      }
    }
    this.layerSrcs = [];
    this.voice?.pause();
  }

  private pauseVideos(except?: HTMLVideoElement | null) {
    for (const m of this.ready) if (m instanceof HTMLVideoElement && m !== except && !m.paused) m.pause();
  }

  async play() {
    if (!this.data.segments.length) return;
    const ctx = sharedAudio();
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});
    if (this.state === "ended" || this.t >= this.total - 0.05) this.t = 0;
    const run = ++this.run;
    // Usually everything is loaded already; if not, wait for the shot at the playhead.
    if (!this.ready[this.segAt(this.t)]) {
      this.setState("loading");
      await this.shots[this.segAt(this.t)]?.catch(() => null);
      if (run !== this.run) return;
    }
    await this.parkVideo(this.segAt(this.t), this.t);
    if (run !== this.run) return;
    this.on.preview?.("off");
    this.setState("playing");
    await this.startAudio(this.t);
    if (run !== this.run) return;
    this.index = -1;
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.frame);
  }

  async resume() {
    return this.play();
  }

  private frame = () => {
    if (this.state !== "playing") return;
    const now = performance.now();
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    this.t = Math.min(this.total, this.t + dt);
    const i = this.segAt(this.t);
    const s = this.data.segments[i];
    if (i !== this.index) {
      this.index = i;
      this.on.clip?.(i);
    }
    const v = this.videoAt(i);
    this.pauseVideos(v);
    if (v && s) {
      const want = s.start + Math.max(0, this.t - this.times[i].from) * s.speed;
      if (v.paused) {
        v.currentTime = want;
        v.playbackRate = s.speed;
        void v.play().catch(() => {});
      } else if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
      if (v.playbackRate !== s.speed) v.playbackRate = s.speed;
    }
    this.drawAt(this.t);
    this.on.progress?.(this.t, this.total);
    // Load the next shot's video onto its first frame ahead of the cut.
    const next = this.videoAt(i + 1);
    const ns = this.data.segments[i + 1];
    if (next && ns && next.paused && Math.abs(next.currentTime - ns.start) > 0.05 && this.times[i].to - this.t < 1.5) next.currentTime = ns.start;
    if (this.t >= this.total - 0.001) {
      if (this.on.loop) {
        // Back to the top: park the first shot and restart the sound with it.
        this.t = 0;
        this.index = -1;
        this.pauseVideos();
        const first = this.videoAt(0);
        const s0 = this.data.segments[0];
        if (first && s0) first.currentTime = s0.start;
        void this.startAudio(0);
        this.last = performance.now();
        this.raf = requestAnimationFrame(this.frame);
        return;
      }
      this.pauseVideos();
      this.stopAudio();
      this.setState("ended");
      return;
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  pause() {
    if (!this.playing) return;
    this.run++;
    cancelAnimationFrame(this.raf);
    this.pauseVideos();
    this.stopAudio();
    this.setState("paused");
    this.on.preview?.("on");
  }

  async seek(t: number) {
    const was = this.playing;
    this.t = Math.max(0, Math.min(this.total, t));
    this.on.progress?.(this.t, this.total);
    this.on.clip?.(this.segAt(this.t));
    if (was) {
      this.run++;
      cancelAnimationFrame(this.raf);
      this.pauseVideos();
      this.stopAudio();
      return this.play();
    }
    if (this.state === "ended" || this.state === "idle") this.setState("paused");
    await this.preview();
  }

  destroy() {
    this.run++;
    cancelAnimationFrame(this.raf);
    this.stopAudio();
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.canvas.remove();
  }
}
