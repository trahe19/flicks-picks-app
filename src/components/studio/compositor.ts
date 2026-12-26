"use client";

/**
 * Draws an edit's frames onto a canvas: shots (videos fit inside the frame, stills fill it, posters
 * over a blurred copy of themselves), every effect from fxFrame, overlays, fades and words. The
 * renderer records it into the posted video; the Studio's instant preview shows it live. Same code,
 * so what you see while editing is exactly what gets posted.
 */
import { TEXT_COLORS, fxFrame } from "@/components/studio/fxframe";
import type { ClipFx, EditData } from "@/services/studio.service";

export type Shot = HTMLVideoElement | HTMLImageElement;

export const once = (el: EventTarget, ev: string, ms = 20000) =>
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
function drawWords(g: CanvasRenderingContext2D, fx: ClipFx, local: number, W: number, H: number) {
  if (!fx.text) return;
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


export /** Load one shot: a video parked on its first frame (its sound routed into the recording), or a still. */
async function loadShot(s: EditData["segments"][number], ac: AudioContext, out: AudioNode, clipVolume: number, cleanups: Array<() => void>): Promise<Shot> {
  if (s.kind === "image") {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.src = s.url!;
    await img.decode().catch(async () => {
      await once(img, "load");
    });
    return img;
  }
  const v = document.createElement("video");
  v.crossOrigin = "anonymous";
  v.playsInline = true;
  v.preload = "auto";
  v.src = s.url!;
  if (s.kind === "giphy") {
    // GIPHY clips are silent: no sound routing.
    v.muted = true;
    cleanups.push(() => {
      v.pause();
      v.removeAttribute("src");
      v.load();
    });
    if (v.readyState < 1) await once(v, "loadedmetadata");
    v.currentTime = s.start;
    await once(v, "seeked").catch(() => {});
    if (v.readyState < 3) await once(v, "canplay").catch(() => {});
    return v;
  }
  const src = ac.createMediaElementSource(v);
  const gain = ac.createGain();
  gain.gain.value = Math.max(0, clipVolume);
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
}


export class Compositor {
  private grain: CanvasPattern | null;
  constructor(
    private g: CanvasRenderingContext2D,
    private W: number,
    private H: number,
  ) {
    this.grain = g.createPattern(noiseTile(), "repeat");
  }
  private sizeOf(m: Shot): [number, number] {
    return m instanceof HTMLVideoElement ? [m.videoWidth || this.W, m.videoHeight || this.H] : [m.naturalWidth || this.W, m.naturalHeight || this.H];
  }
  /** Videos fit inside the frame; stills fill it (posters sit on a blurred copy of themselves). */
  fit(m: Shot): readonly [number, number] {
    const { W, H } = this;
    const [w, h] = this.sizeOf(m);
    const r = m instanceof HTMLVideoElement || Math.abs(w / h - W / H) > 0.35 ? Math.min(W / w, H / h) : Math.max(W / w, H / h);
    return [w * r, h * r] as const;
  }
  private backdrop(m: Shot) {
    if (m instanceof HTMLVideoElement) return;
    const { g, W, H } = this;
    const [w, h] = this.sizeOf(m);
    if (Math.abs(w / h - W / H) <= 0.35) return;
    const r = Math.max(W / w, H / h) * 1.1;
    g.save();
    g.filter = "blur(28px) brightness(0.55)";
    g.drawImage(m, (W - w * r) / 2, (H - h * r) / 2, w * r, h * r);
    g.restore();
  }
  /** A shot with no effects (the cover frame). */
  drawPlain(m: Shot) {
    const { g, W, H } = this;
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    this.backdrop(m);
    const [dw, dh] = this.fit(m);
    g.drawImage(m, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  /** Shot i at `editT` seconds into the edit, with all its effects. */
  draw(edit: EditData, times: Array<{ from: number; to: number }>, i: number, v: Shot, editT: number) {
    const { g, W, H } = this;
    const grain = this.grain;
    const fit = (m: Shot) => this.fit(m);
    const backdrop = (m: Shot) => this.backdrop(m);
      const s = edit.segments[i];
      const span = times[i];
      const local = Math.max(0, editT - span.from);
      const dur = Math.max(0.01, span.to - span.from);
      const fx = s.fx ?? {};
      const fr = fxFrame(fx, local, dur, editT, edit.beat);
      g.save();
      g.fillStyle = "#000";
      g.fillRect(0, 0, W, H);
      backdrop(v);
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
      drawWords(g, fx, local, W, H);
    }
}
