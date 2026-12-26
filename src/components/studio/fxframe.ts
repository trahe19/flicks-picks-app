/**
 * Clip effects as numbers for one moment: the Studio's live preview (CSS on the players) and the
 * renderer (drawing on a canvas) both use this, so a posted video looks exactly like the preview.
 */
import type { ClipFx } from "@/services/studio.service";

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
export const MOVE = 0.45;
export const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
/** Repeatable pseudo-random number in 0–1 for a step (glitch jumps). */
export const hash = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;
export const OVERLAY_CSS: Record<string, string> = {
  letterbox: "background:linear-gradient(#000 0 11%,transparent 11% 89%,#000 89%)",
  vignette: "background:radial-gradient(ellipse at center,transparent 50%,rgba(0,0,0,.78) 100%)",
  grain: `background-image:${GRAIN};mix-blend-mode:overlay;opacity:.55`,
  vhs: "background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 1px,transparent 1px 3px),linear-gradient(90deg,rgba(255,0,80,.08),rgba(0,200,255,.08));mix-blend-mode:multiply",
  glow: "background:radial-gradient(ellipse at center,rgba(255,255,255,.35),transparent 70%);mix-blend-mode:screen",
  leak: "background:linear-gradient(115deg,rgba(255,120,40,.55),transparent 40%,transparent 65%,rgba(255,60,140,.45));mix-blend-mode:screen",
  border: "box-shadow:inset 0 0 0 clamp(6px,2.2cqw,18px) #fff",
};


export interface FxFrame {
  /** CSS / canvas filter string. */
  filter: string;
  /** Movement: translate in % of the frame, rotate in degrees, scale. */
  tx: number;
  ty: number;
  rot: number;
  scale: number;
  mirror: boolean;
  /** Black (fades) and white (flash, strobe) over the picture, 0–1. */
  dark: number;
  white: number;
  overlays: Set<string>;
  /** Film grain offset (px) and light-leak strength for this moment. */
  grain: [number, number];
  leak: number;
}

/** Every effect on a clip at `local` seconds into it (`t` = the edit's clock, for beat and glitch timing). */
export function fxFrame(fx: ClipFx, local: number, dur: number, t: number, beat?: { period: number; at: number }): FxFrame {
  const p = local / dur;
  let dark = 0;
  if (fx.fadeIn) dark = Math.max(dark, 1 - local / fx.fadeIn);
  if (fx.fadeOut) dark = Math.max(dark, 1 - (dur - local) / fx.fadeOut);
  let white = fx.flash && local < 0.4 ? 1 - local / 0.4 : 0;
  if (fx.strobe) white = Math.max(white, Math.floor(local * 10) % 2 ? 0 : 0.5);
  const overlays = new Set(fx.overlays ?? []);
  if (fx.glitch) overlays.add("vhs");

  const f: string[] = [];
  const look = CLIP_FILTERS[fx.filter ?? "none"];
  if (look) f.push(look);
  if (fx.bright) f.push(`brightness(${1 + fx.bright * 0.5})`);
  if (fx.contrast) f.push(`contrast(${1 + fx.contrast * 0.6})`);
  if (fx.sat) f.push(`saturate(${Math.max(0, 1 + fx.sat)})`);
  if (fx.warmth) f.push(fx.warmth > 0 ? `sepia(${fx.warmth * 0.45}) saturate(${1 + fx.warmth * 0.3})` : `hue-rotate(${fx.warmth * -18}deg) saturate(${1 - fx.warmth * 0.15})`);
  let blur = (fx.blur ?? 0) * 8;
  let scale = 1;
  let tx = 0;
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
      const period = beat?.period ?? 0.5;
      const phase = ((((t - (beat?.at ?? 0)) / period) % 1) + 1) % 1;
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
        const r = hash(Math.floor(t * 30));
        tx += (r - 0.5) * 12 * q;
        hue += r > 0.5 ? 90 : -90;
        scale *= 1 + 0.08 * q;
        break;
      }
      case "pop": {
        const x = 1 - q;
        scale *= out ? 1 - 0.4 * q : x < 0.7 ? 0.6 + 0.6 * (x / 0.7) : 1.2 - 0.2 * ((x - 0.7) / 0.3);
        break;
      }
    }
  };
  move(fx.intro, 1 - ease(local / MOVE), false);
  move(fx.outro, ease(1 - (dur - local) / MOVE), true);
  if (fx.glitch) {
    const step = Math.floor(t * 12);
    if (hash(step) > 0.72) {
      tx += (hash(step + 3) - 0.5) * 6;
      hue += hash(step + 5) > 0.5 ? 70 : -70;
    }
  }
  if (hue) f.push(`hue-rotate(${hue}deg)`);
  if (blur > 0.1) f.push(`blur(${blur.toFixed(1)}px)`);
  const g = Math.floor(t * 24);
  return {
    filter: f.join(" "),
    tx,
    ty,
    rot,
    scale,
    mirror: !!fx.mirror,
    dark: Math.min(1, Math.max(0, dark)),
    white,
    overlays,
    grain: [Math.floor(hash(g) * 160), Math.floor(hash(g + 7) * 160)],
    leak: 0.55 + 0.35 * Math.sin(t * 1.7),
  };
}
