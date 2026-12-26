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
import { Compositor, loadShot, once, type Shot } from "@/components/studio/compositor";
import type { EditData } from "@/services/studio.service";

export const RENDER_W = 1280;
export const RENDER_H = 720;
/** Storage takes files up to 50 MB: the bitrate is set so even a long edit fits. */
const MAX_FILE_BYTES = 45 * 1024 * 1024;

/**
 * Every shot is one of your uploads or a still (so it can be recorded into a file). GIPHY clips
 * aren't recorded (their content stays on GIPHY): those edits play live in the instant player.
 */
export function canRender(edit: EditData): boolean {
  return edit.segments.length > 0 && edit.segments.every((s) => (s.kind === "upload" || s.kind === "image") && !!s.url);
}

/** No YouTube clips: the whole edit plays in the instant canvas player (Studio and Lobby). */
export function canCanvas(edit: Pick<EditData, "segments">): boolean {
  return edit.segments.length > 0 && edit.segments.every((s) => (s.kind === "upload" || s.kind === "image" || s.kind === "giphy") && !!s.url);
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

/**
 * Record the edit into one file. `onProgress` gets 0–1. Keep the tab open while it runs
 * (browsers pause pages in the background).
 */
export async function renderEdit(edit: EditData, onProgress: (p: number) => void, signal?: AbortSignal): Promise<RenderResult> {
  if (!canRender(edit)) throw new Error("Only edits made of your own clips and stills can be made into a video.");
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
  const comp = new Compositor(g, W, H);

  const ac = new AudioContext();
  if (ac.state === "suspended") await ac.resume().catch(() => {});
  const out = ac.createMediaStreamDestination();
  const cleanups: Array<() => void> = [];

  try {
    // One element per shot: videos loaded and parked on their first frame, stills loaded, so cuts are instant.
    const media = await Promise.all(edit.segments.map((s) => loadShot(s, ac, out, edit.clipVolume, cleanups)));
    const vids = media;
    if (signal?.aborted) throw new Error("Cancelled.");

    // Poster: the first frame.
    const first = vids[0];
    comp.drawPlain(first);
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

    const draw = (i: number, v: Shot, editT: number) => comp.draw(edit, times, i, v, editT);

    // Get the song and sound layers decoded first, so recording, music and picture start together.
    if (edit.music) await decodeTrack(ac, edit.music.track.audio).catch(() => null);
    for (const l of edit.layers ?? []) await decodeTrack(ac, l.track.audio).catch(() => null);
    // Warm up every clip's decoder (a first play() takes a moment, which would land cuts late),
    // then park each on its first frame again.
    for (let i = 0; i < vids.length; i++) {
      const v = vids[i];
      if (!(v instanceof HTMLVideoElement)) continue;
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
      if (!(v instanceof HTMLVideoElement)) {
        // A still: shown for its length, timed by the clock.
        const t0 = performance.now();
        const len = s.end - s.start;
        await new Promise<void>((resolve) => {
          const step = () => {
            if (signal?.aborted) return resolve();
            const local = Math.min(len, (performance.now() - t0) / 1000);
            const editT = times[i].from + local;
            draw(i, v, editT);
            onProgress(Math.min(1, editT / total));
            if (local >= len) return resolve();
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
        continue;
      }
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
