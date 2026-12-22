"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Music2, Pause, Play, X } from "lucide-react";

/**
 * Background music for a page (a movie's soundtrack, or someone's profile theme). Tries to start by
 * itself; browsers sometimes block that until the visitor has tapped the page, so it then waits for
 * a tap on the little player. Turn it off for good under Profile → Music.
 */
export function ThemeMusic({ src, title, artwork }: { src: string; title: string; artwork?: string | null }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.volume = 0.45;
    a.play().catch(() => {});
    // Other previews on the page take over when they start.
    const other = (e: Event) => {
      if (e.target !== a) a.pause();
    };
    document.addEventListener("play", other, true);
    return () => {
      document.removeEventListener("play", other, true);
      a.pause();
    };
  }, [src]);

  if (closed) return null;
  return (
    <div className="fixed bottom-20 left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-black/85 py-1.5 pl-1.5 pr-2 text-white shadow-2xl ring-1 ring-white/15 backdrop-blur md:bottom-5">
      {artwork ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={artwork} alt="" className={playing ? "size-8 animate-[spin_6s_linear_infinite] rounded-full object-cover" : "size-8 rounded-full object-cover"} />
      ) : (
        <span className="flex size-8 items-center justify-center rounded-full bg-white/10">
          <Music2 className="size-4" />
        </span>
      )}
      <button
        onClick={() => {
          const a = audio.current;
          if (!a) return;
          if (a.paused) a.play().catch(() => {});
          else a.pause();
        }}
        aria-label={playing ? "Pause music" : "Play music"}
        className="flex size-7 items-center justify-center rounded-full bg-white text-black"
      >
        {playing ? <Pause className="size-3.5 fill-black" /> : <Play className="ml-0.5 size-3.5 fill-black" />}
      </button>
      <span className="min-w-0 max-w-48 truncate text-xs">{title}</span>
      <Link href="/profile#music" className="hidden text-[10px] text-white/50 hover:text-white sm:inline">Autoplay settings</Link>
      <button onClick={() => { audio.current?.pause(); setClosed(true); }} aria-label="Close player" className="rounded-full p-1 text-white/60 hover:text-white">
        <X className="size-3.5" />
      </button>
      <audio ref={audio} src={src} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    </div>
  );
}
