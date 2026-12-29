/* eslint-disable @next/next/no-img-element */
/**
 * Shared look for link-preview images (what shows when a FlicksPicks link is pasted into a group
 * chat or a post): warm charcoal, one gold accent, posters first. Rendered by next/og.
 */
import type { ReactNode } from "react";

export const OG_SIZE = { width: 1200, height: 630 };
export const GOLD = "#f5b942";
const BG = "#14110d";

/** TMDB images are stored as full URLs or as paths; the image renderer needs full ones. */
export function img(src: string | null | undefined, size = "w500"): string | null {
  if (!src) return null;
  if (src.startsWith("http")) return src;
  return `https://image.tmdb.org/t/p/${size}${src.startsWith("/") ? "" : "/"}${src}`;
}

export function Frame({ children, backdrop }: { children: ReactNode; backdrop?: string | null }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: BG, color: "#f4efe6", fontFamily: "sans-serif" }}>
      {backdrop && <img src={backdrop} alt="" width={1200} height={630} style={{ position: "absolute", inset: 0, objectFit: "cover", opacity: 0.18 }} />}
      <div style={{ position: "absolute", inset: 0, display: "flex", background: "linear-gradient(90deg, rgba(20,17,13,0.98) 35%, rgba(20,17,13,0.6))" }} />
      <div style={{ position: "relative", display: "flex", width: "100%", height: "100%", padding: 56 }}>{children}</div>
      <div style={{ position: "absolute", left: 56, bottom: 40, display: "flex", fontSize: 26, fontWeight: 800, letterSpacing: 4, color: GOLD }}>FLICKSPICKS</div>
    </div>
  );
}

export function Poster({ src, w = 300 }: { src: string | null; w?: number }) {
  const h = Math.round(w * 1.5);
  return src ? (
    <img src={src} alt="" width={w} height={h} style={{ width: w, height: h, objectFit: "cover", borderRadius: 14, boxShadow: "0 20px 50px rgba(0,0,0,0.6)" }} />
  ) : (
    <div style={{ width: w, height: h, borderRadius: 14, border: "2px dashed rgba(255,255,255,0.15)", display: "flex" }} />
  );
}
