"use client";

/**
 * Turns an edit into one video file, the way TikTok and Instagram posts work: every cut, effect,
 * word on screen, the song (with its speed, bass and reverb), sound layers and voiceover are baked
 * into a single MP4 (WebM where the browser can't record MP4). The Lobby then plays that file like
 * any other video, instantly, with nothing to stitch together.
 *
 * It plays the edit through once, out of sight, drawing each frame onto a canvas and recording it,
 * so it takes about as long as the edit. Only edits made of your own uploaded clips can be rendered
 * (YouTube's player can't be recorded).
 */
import { decodeTrack, editLength, playMusic, segmentTimes } from "@/components/studio/engine";
import { TEXT_COLORS, fxFrame } from "@/components/studio/fxframe";
import type { ClipFx, EditData } from "@/services/studio.service";

export const RENDER_W = 1280;
export const RENDER_H = 720;
/** Storage takes files up to 50 MB: the bitrate is set so even a long edit fits. */
const MAX_FILE_BYTES = 45 * 1024 * 1024;

/** Every clip is one of your uploads (so it can be recorded into a file). */
export function canRender(edit: EditData): boolean {
  return edit.segments.length > 0 && edit.segments.every((s) => s.kind === "upload" && !!s.url);
}

export function renderType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return options.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

export interface RenderResult {
  blob: Blob;
  type: string;
  ext: "mp4" | "webm";
  /** A small JPEG of the first frame (data URL), for the cover. */
  poster: string | null;
}

const once = (el: EventTarget, ev: string, ms = 20000) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("A clip took too long to load.")), ms);
    el.addEventListener(
      ev,
      () => {
        clearTimeout(t);
        resolve();
      },
      { once: true },
    );
  });

/** A small square of noise for the film-grain overlay. */
function noiseTile(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const g = c.getContext("2d")!;
  const img = g.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(Math.random() * 255);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function wrapLines(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (g.measureText(next).width > max && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Words on screen, drawn to match the Studio's text styles. */
function drawWords(g: CanvasRenderingContext2D, fx: ClipFx, local: number) {
  if (!fx.text) return;
  const W = RENDER_W;
  const H = RENDER_H;
  const style = fx.textStyle ?? "classic";
  const color = TEXT_COLORS[fx.textColor ?? "white"] ?? "#fff";
  const size = style === "bold" ? Math.min(52, W * 0.06) : style === "subtitle" ? Math.min(26, W * 0.032) : Math.min(34, W * 0.042);
  const px = size * (W / 800); // the Studio's text sizes are for a smaller frame
  const text = style === "bold" ? fx.text.toUpperCase() : style === "typewriter" ? fx.text.slice(0, Math.max(1, Math.floor(local * 22))) : fx.text;
  const weight = style === "subtitle" ? 600 : style === "typewriter" ? 700 : style === "bold" || style === "outline" || style === "pop" ? 900 : 800;
  const family = style === "typewriter" ? "ui-monospace, Menlo, monospace" : "system-ui, -apple-system, Segoe UI, sans-serif";
  g.save();
  g.font = `${weight} ${px}px ${family}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const lines = wrapLines(g, text, W * 0.88);
  const lh = px * 1.15;
  const pos = fx.textPos ?? "bottom";
  const block = lines.length * lh;
  const top = pos === "top" ? H * 0.08 : pos === "middle" ? (H - block) / 2 : H - (style === "subtitle" ? H * 0.06 : H * 0.09) - block;
  if (style === "pop") {
    const x = Math.min(1, local / 0.3);
    const k = x < 0.7 ? 0.4 + 0.8 * (x / 0.7) : 1.2 - 0.2 * ((x - 0.7) / 0.3);
    g.translate(W / 2, top + block / 2);
    g.scale(k, k);
    g.translate(-W / 2, -(top + block / 2));
  }
  lines.forEach((ln, n) => {
    const y = top + lh * n + lh / 2;
    if (style === "box" || style === "subtitle") {
      const w = g.measureText(ln).width + px * 0.9;
      g.fillStyle = style === "box" ? "rgba(0,0,0,.78)" : "rgba(0,0,0,.6)";
      g.fillRect(W / 2 - w / 2, y - lh / 2, w, lh);
    }
    g.shadowColor = "transparent";
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    if (style === "classic" || style === "typewriter") {
      g.shadowColor = "rgba(0,0,0,.85)";
      g.shadowBlur = px * 0.3;
      g.shadowOffsetY = px * 0.06;
    } else if (style === "bold" || style === "pop") {
      g.shadowColor = "#000";
      g.shadowOffsetY = px * 0.09;
    } else if (style === "neon") {
      g.shadowColor = color;
      g.shadowBlur = px * 0.9;
    }
    if (style === "outline") {
      g.lineWidth = Math.max(2, px * 0.12);
      g.strokeStyle = "#000";
      g.lineJoin = "round";
      g.strokeText(ln, W / 2, y);
    }
    g.fillStyle = style === "neon" ? "#fff" : color;
    g.fillText(ln, W / 2, y);
    if (style === "neon") g.fillText(ln, W / 2, y);
  });
  g.restore();
}

/**
 * Record the edit into one file. `onProgress` gets 0–1. Keep the tab open while it runs
 * (browsers pause pages in the background).
 */
export async function renderEdit(edit: EditData, onProgress: (p: number) => void, signal?: AbortSignal): Promise<RenderResult> {
  if (!canRender(edit)) throw new Error("Only edits made of your own uploaded clips can be made into a video.");
  const type = renderType();
  if (!type) throw new Error("This browser can't make videos. Try Chrome or Safari.");
  const total = editLength(edit);
  const times = segmentTimes(edit);
  const W = RENDER_W;
  const H = RENDER_H;

  // The canvas has to be on the page for some browsers to record it; it sits out of sight.
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.style.cssText = "position:fixed;left:-99999px;top:0;width:2px;height:2px;pointer-events:none";
  document.body.appendChild(canvas);
  const g = canvas.getContext("2d")!;
  const grain = g.createPattern(noiseTile(), "repeat");

  const ac = new AudioContext();
  if (ac.state === "suspended") await ac.resume().catch(() => {});
  const out = ac.createMediaStreamDestination();
  const cleanups: Array<() => void> = [];

  try {
    // One video element per clip, each loaded and parked on its first frame, so cuts are instant.
    const vids = await Promise.all(
      edit.segments.map(async (s) => {
        const v = document.createElement("video");
        v.crossOrigin = "anonymous";
        v.playsInline = true;
        v.preload = "auto";
        v.src = s.url!;
        const src = ac.createMediaElementSource(v);
        const gain = ac.createGain();
        gain.gain.value = Math.max(0, edit.clipVolume);
        src.connect(gain).connect(out);
        cleanups.push(() => {
          v.pause();
          v.removeAttribute("src");
          v.load();
        });
        if (v.readyState < 1) await once(v, "loadedmetadata");
        v.currentTime = s.start;
        await once(v, "seeked");
        if (v.readyState < 3) await once(v, "canplay").catch(() => {});
        return v;
      }),
    );
    if (signal?.aborted) throw new Error("Cancelled.");

    // Poster: the first frame.
    const first = vids[0];
    const fit = (v: HTMLVideoElement) => {
      const r = Math.min(W / (v.videoWidth || W), H / (v.videoHeight || H));
      return [(v.videoWidth || W) * r, (v.videoHeight || H) * r] as const;
    };
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    {
      const [dw, dh] = fit(first);
      g.drawImage(first, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }
    let poster: string | null = null;
    try {
      const small = document.createElement("canvas");
      small.width = 480;
      small.height = 270;
      small.getContext("2d")!.drawImage(canvas, 0, 0, 480, 270);
      poster = small.toDataURL("image/jpeg", 0.72);
    } catch {
      /* no cover */
    }

    // Sounds: the song through its effects, sound layers at their spots, the voiceover.
    let stopMusic: (() => void) | null = null;
    const startSounds = async () => {
      const m = edit.music;
      if (m) {
        const ok = await decodeTrack(ac, m.track.audio).then(() => true).catch(() => false);
        if (ok) stopMusic = await playMusic(ac, m, m.start ?? 0, out);
        else {
          // Its server doesn't allow effects: record it plainly (speed only).
          const el = new Audio();
          el.crossOrigin = "anonymous";
          el.src = m.track.audio;
          el.playbackRate = m.rate;
          (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false;
          el.currentTime = m.start ?? 0;
          const gain = ac.createGain();
          gain.gain.value = m.volume;
          ac.createMediaElementSource(el).connect(gain).connect(out);
          await el.play().catch(() => {});
          stopMusic = () => el.pause();
        }
      }
      for (const l of edit.layers ?? []) {
        const buf = await decodeTrack(ac, l.track.audio).catch(() => null);
        if (!buf) continue;
        const src = ac.createBufferSource();
        src.buffer = buf;
        const gain = ac.createGain();
        gain.gain.value = l.volume;
        src.connect(gain).connect(out);
        src.start(ac.currentTime + l.at, l.start, Math.min(l.length, Math.max(0, total - l.at)));
        cleanups.push(() => {
          try {
            src.stop();
          } catch {
            /* done */
          }
        });
      }
      if (edit.voice) {
        const el = new Audio();
        el.crossOrigin = "anonymous";
        el.src = edit.voice.url;
        const gain = ac.createGain();
        gain.gain.value = edit.voice.volume;
        ac.createMediaElementSource(el).connect(gain).connect(out);
        await el.play().catch(() => {});
        cleanups.push(() => el.pause());
      }
    };

    // Recorder: the canvas picture plus everything sent to `out`.
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]);
    const audioBps = 128_000;
    const videoBps = Math.max(1_000_000, Math.min(5_000_000, Math.floor((MAX_FILE_BYTES * 8) / Math.max(1, total)) - audioBps));
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: videoBps, audioBitsPerSecond: audioBps });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((r) => (rec.onstop = () => r()));

    const draw = (i: number, v: HTMLVideoElement, editT: number) => {
      const s = edit.segments[i];
      const span = times[i];
      const local = Math.max(0, editT - span.from);
      const dur = Math.max(0.01, span.to - span.from);
      const fx = s.fx ?? {};
      const fr = fxFrame(fx, local, dur, editT, edit.beat);
      g.save();
      g.fillStyle = "#000";
      g.fillRect(0, 0, W, H);
      g.filter = fr.filter || "none";
      g.translate(W / 2 + (fr.tx / 100) * W, H / 2 + (fr.ty / 100) * H);
      if (fr.rot) g.rotate((fr.rot * Math.PI) / 180);
      g.scale(fr.scale * (fr.mirror ? -1 : 1), fr.scale);
      const [dw, dh] = fit(v);
      g.drawImage(v, -dw / 2, -dh / 2, dw, dh);
      g.restore();
      // Overlays.
      for (const k of fr.overlays) {
        g.save();
        if (k === "letterbox") {
          g.fillStyle = "#000";
          g.fillRect(0, 0, W, H * 0.11);
          g.fillRect(0, H * 0.89, W, H * 0.11);
        } else if (k === "vignette") {
          const r = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) / 2);
          r.addColorStop(0, "rgba(0,0,0,0)");
          r.addColorStop(1, "rgba(0,0,0,.78)");
          g.fillStyle = r;
          g.fillRect(0, 0, W, H);
        } else if (k === "grain" && grain) {
          g.globalCompositeOperation = "overlay";
          g.globalAlpha = 0.35;
          g.translate(fr.grain[0], fr.grain[1]);
          g.fillStyle = grain;
          g.fillRect(-fr.grain[0], -fr.grain[1], W, H);
        } else if (k === "vhs") {
          g.globalCompositeOperation = "multiply";
          g.fillStyle = "rgba(0,0,0,.28)";
          for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
          g.globalCompositeOperation = "source-over";
          const lg = g.createLinearGradient(0, 0, W, 0);
          lg.addColorStop(0, "rgba(255,0,80,.08)");
          lg.addColorStop(1, "rgba(0,200,255,.08)");
          g.fillStyle = lg;
          g.fillRect(0, 0, W, H);
        } else if (k === "glow") {
          g.globalCompositeOperation = "screen";
          const r = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.55);
          r.addColorStop(0, "rgba(255,255,255,.35)");
          r.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = r;
          g.fillRect(0, 0, W, H);
        } else if (k === "leak") {
          g.globalCompositeOperation = "screen";
          g.globalAlpha = Math.max(0, Math.min(1, fr.leak));
          const lg = g.createLinearGradient(0, 0, W, H);
          lg.addColorStop(0, "rgba(255,120,40,.55)");
          lg.addColorStop(0.4, "rgba(0,0,0,0)");
          lg.addColorStop(0.65, "rgba(0,0,0,0)");
          lg.addColorStop(1, "rgba(255,60,140,.45)");
          g.fillStyle = lg;
          g.fillRect(0, 0, W, H);
        } else if (k === "border") {
          const b = Math.min(18, W * 0.022) * (W / 800);
          g.strokeStyle = "#fff";
          g.lineWidth = b * 2;
          g.strokeRect(0, 0, W, H);
        }
        g.restore();
      }
      if (fr.dark > 0) {
        g.fillStyle = `rgba(0,0,0,${fr.dark})`;
        g.fillRect(0, 0, W, H);
      }
      if (fr.white > 0) {
        g.fillStyle = `rgba(255,255,255,${fr.white})`;
        g.fillRect(0, 0, W, H);
      }
      drawWords(g, fx, local);
    };

    // Get the song and sound layers decoded first, so recording, music and picture start together.
    if (edit.music) await decodeTrack(ac, edit.music.track.audio).catch(() => null);
    for (const l of edit.layers ?? []) await decodeTrack(ac, l.track.audio).catch(() => null);
    // Warm up every clip's decoder (a first play() takes a moment, which would land cuts late),
    // then park each on its first frame again.
    for (let i = 0; i < vids.length; i++) {
      const v = vids[i];
      await v.play().catch(() => {});
      await new Promise((r) => setTimeout(r, 60));
      v.pause();
      v.currentTime = edit.segments[i].start;
      await once(v, "seeked").catch(() => {});
    }
    // Play it through.
    rec.start(1000);
    await startSounds();
    for (let i = 0; i < vids.length; i++) {
      if (signal?.aborted) break;
      const s = edit.segments[i];
      const v = vids[i];
      v.playbackRate = s.speed;
      await v.play();
      await new Promise<void>((resolve) => {
        const step = () => {
          if (signal?.aborted) return resolve();
          const editT = times[i].from + Math.max(0, v.currentTime - s.start) / s.speed;
          draw(i, v, Math.min(times[i].to, editT));
          onProgress(Math.min(1, editT / total));
          if (v.currentTime >= s.end - 0.02 || v.ended) {
            v.pause();
            return resolve();
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }
    // A last moment so the final frame and sound make it into the file.
    await new Promise((r) => setTimeout(r, 120));
    rec.stop();
    await stopped;
    (stopMusic as (() => void) | null)?.();
    if (signal?.aborted) throw new Error("Cancelled.");
    const blob = new Blob(chunks, { type: type.split(";")[0] });
    onProgress(1);
    return { blob, type: type.split(";")[0], ext: type.startsWith("video/mp4") ? "mp4" : "webm", poster };
  } finally {
    for (const c of cleanups) c();
    void ac.close().catch(() => {});
    canvas.remove();
  }
}
