"use client";

import { useEffect, useRef } from "react";
import { stopAllSound } from "@/components/media/bus";

/** Only YouTube embeds are allowed into the iframe. */
function safeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    if (!u.pathname.startsWith("/embed/")) return null;
    return `https://www.youtube-nocookie.com${u.pathname}`;
  } catch {
    return null;
  }
}

export function MovieTrailer({ url, title }: { url: string | null; title: string }) {
  const src = url ? safeEmbedUrl(url) : null;
  const frame = useRef<HTMLIFrameElement | null>(null);
  // A click into the trailer moves focus into its frame (the page loses focus): stop the
  // soundtrack and any previews so the two don't play over each other.
  useEffect(() => {
    const onBlur = () => {
      setTimeout(() => {
        if (document.activeElement === frame.current) stopAllSound();
      }, 0);
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, []);
  if (!src) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Trailer</h2>
      <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
        <iframe
          ref={frame}
          src={src}
          title={`${title} trailer`}
          className="absolute inset-0 size-full"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    </section>
  );
}
