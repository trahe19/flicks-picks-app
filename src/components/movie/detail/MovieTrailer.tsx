"use client";

import { useEffect, useRef, useState } from "react";

/** Only YouTube embeds are allowed into the iframe. */
function safeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    if (!u.pathname.startsWith("/embed/")) return null;
    // enablejsapi lets the page pause the trailer when another sound starts, and hear YouTube's errors.
    return `https://www.youtube-nocookie.com${u.pathname}?enablejsapi=1`;
  } catch {
    return null;
  }
}

const watchUrl = (embed: string) => `https://www.youtube.com/watch?v=${new URL(embed).pathname.split("/").pop()}`;

/**
 * Plays the first trailer YouTube allows here. Age-restricted trailers can only be watched on
 * YouTube itself, so when YouTube refuses one (errors 100/101/150) the next is tried; if none
 * play, the trailer opens on YouTube instead.
 */
export function MovieTrailer({ url, urls, title, poster }: { url: string | null; urls?: string[]; title: string; poster?: string | null }) {
  const list = [...new Set([...(urls ?? []), ...(url ? [url] : [])].map(safeEmbedUrl).filter((x): x is string => !!x))];
  const [at, setAt] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const src = list[at];

  useEffect(() => {
    if (!src) return;
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (d?.event === "onError" && [100, 101, 150].includes(Number(d.info))) setAt((n) => n + 1);
      } catch {
        /* not a YouTube message */
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [src]);

  if (!list.length) return null;
  // Ask the player to report its events (that's how errors reach the page).
  const listen = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Trailer</h2>
      <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
        {src ? (
          <iframe
            key={src}
            ref={frame}
            src={src}
            title={`${title} trailer`}
            className="absolute inset-0 size-full"
            loading="lazy"
            onLoad={listen}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <a href={watchUrl(list[0])} target="_blank" rel="noopener noreferrer" className="group absolute inset-0 grid place-items-center">
            {poster && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={poster} alt="" className="absolute inset-0 size-full object-cover opacity-40 transition-opacity group-hover:opacity-50" />
            )}
            <span className="relative rounded-full border border-white/20 bg-black/60 px-4 py-2 text-sm font-medium text-white">
              Age-restricted. Watch on YouTube
            </span>
          </a>
        )}
      </div>
    </section>
  );
}
