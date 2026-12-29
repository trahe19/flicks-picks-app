"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clapperboard, Music2, Popcorn, Search, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { loadYouTube, ytThumb, type YTPlayer } from "@/components/clips/youtube";
import { createClipAction, searchTracksAction } from "@/app/actions/recast";
import type { ClipTrack, ClipVideo } from "@/services/clip.service";
import { cn } from "@/lib/utils";
import { ownWords } from "@/utils/own-words";

const MAX = 15;

/** Make a clip: pick a video and a moment, add a royalty-free song and a caption, post it. */
export function ClipMaker({ movieId, movieTitle, videos, signedIn }: { movieId: string; movieTitle: string; videos: ClipVideo[]; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  if (!videos.length) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="gap-1.5">
        <Clapperboard className="size-4" /> Make a clip
      </Button>
      {open && <Composer movieId={movieId} movieTitle={movieTitle} videos={videos} signedIn={signedIn} onClose={() => setOpen(false)} />}
    </>
  );
}

function Composer({ movieId, movieTitle, videos, signedIn, onClose }: { movieId: string; movieTitle: string; videos: ClipVideo[]; signedIn: boolean; onClose: () => void }) {
  const [video, setVideo] = useState(videos[0]);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(10);
  const [q, setQ] = useState("");
  const [tracks, setTracks] = useState<ClipTrack[]>([]);
  const [configured, setConfigured] = useState(true);
  const [track, setTrack] = useState<ClipTrack | null>(null);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [postedId, setPostedId] = useState<string | null>(null);
  const [pending, startPost] = useTransition();
  const host = useRef<HTMLDivElement | null>(null);
  const player = useRef<YTPlayer | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The video player for choosing the moment.
  useEffect(() => {
    let p: YTPlayer | null = null;
    let cancelled = false;
    loadYouTube().then((YT) => {
      if (cancelled || !host.current) return;
      const el = document.createElement("div");
      host.current.innerHTML = "";
      host.current.appendChild(el);
      p = new YT.Player(el, { videoId: video.key, width: "100%", height: "100%", playerVars: { controls: 1, modestbranding: 1, rel: 0, playsinline: 1 } });
      player.current = p;
    });
    return () => {
      cancelled = true;
      p?.destroy();
      player.current = null;
    };
  }, [video.key]);

  // Songs: popular this week until you search.
  useEffect(() => {
    const t = setTimeout(() => {
      searchTracksAction(q).then((r) => {
        setTracks(r.tracks);
        setConfigured(r.configured);
      });
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const preview = () => {
    const p = player.current;
    if (!p) return;
    if (stopTimer.current) clearTimeout(stopTimer.current);
    p.seekTo(start, true);
    if (track) p.mute();
    else p.unMute();
    p.playVideo();
    if (track && audio.current) {
      audio.current.currentTime = 0;
      audio.current.play().catch(() => {});
    }
    stopTimer.current = setTimeout(() => {
      p.pauseVideo();
      audio.current?.pause();
    }, length * 1000);
  };

  const post = () =>
    startPost(async () => {
      setError(null);
      const r = await createClipAction({ movieId, videoKey: video.key, start, end: start + length, track, caption });
      if (r.id) setPostedId(r.id);
      else setError(r.error ?? "Couldn't post that.");
    });

  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-card p-5 ring-1 ring-white/10 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Make a clip from {movieTitle}</h2>
            <p className="text-sm text-muted-foreground">
              Pick a moment, add a song, post it to the Lobby. Want to splice clips, change speed or add your voice?{" "}
              <Link href="/studio" className="font-medium text-primary hover:underline">Open the Studio</Link>
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 hover:bg-accent">
            <X className="size-5" />
          </button>
        </div>

        {postedId ? (
          <div className="space-y-3 py-8 text-center">
            <Popcorn className="mx-auto size-10 text-primary" />
            <p className="text-lg font-semibold">Your clip is in the Lobby</p>
            <Link href={`/r/${postedId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              See it <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {/* 1. Video */}
            {videos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {videos.map((v) => (
                  <button key={v.key} onClick={() => { setVideo(v); setStart(0); }} className={cn("w-36 shrink-0 overflow-hidden rounded-lg text-left ring-2 transition", v.key === video.key ? "ring-primary" : "ring-transparent opacity-70 hover:opacity-100")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ytThumb(v.key)} alt="" className="aspect-video w-full object-cover" />
                    <span className="block truncate bg-black/60 px-2 py-1 text-[11px]">{v.type}: {v.name}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="relative aspect-video overflow-hidden rounded-xl bg-black [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full">
              <div ref={host} className="absolute inset-0" />
            </div>

            {/* 2. Moment */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
              <Button size="sm" variant="secondary" onClick={() => setStart(Math.floor(player.current?.getCurrentTime() ?? 0))}>
                Start here
              </Button>
              <span className="text-sm tabular-nums text-muted-foreground">
                {mmss(start)} → {mmss(start + length)}
              </span>
              <label className="flex flex-1 items-center gap-2 text-xs text-muted-foreground">
                Length
                <input type="range" min={3} max={MAX} value={length} onChange={(e) => setLength(Number(e.target.value))} className="flex-1 accent-[var(--primary)]" />
                <span className="w-7 tabular-nums text-foreground">{length}s</span>
              </label>
              <Button size="sm" onClick={preview}>Preview</Button>
            </div>

            {/* 3. Music */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-sm font-semibold"><Music2 className="size-4 text-primary" /> Add music</p>
                <button onClick={() => setTrack(null)} className={cn("inline-flex items-center gap-1 text-xs", !track ? "text-primary" : "text-muted-foreground hover:text-foreground")}>
                  <VolumeX className="size-3.5" /> No music (keep the clip&apos;s sound)
                </button>
              </div>
              {configured ? (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search royalty-free songs (try: epic, chill, 80s, sad piano)" className="w-full rounded-md border bg-background py-2 pl-8 pr-2 text-sm" />
                  </div>
                  <ul className="max-h-56 space-y-1 overflow-y-auto rounded-xl border p-1">
                    {tracks.map((t) => (
                      <li key={t.id} className={cn("flex items-center gap-2 rounded-lg p-1.5", track?.id === t.id && "bg-primary/10 ring-1 ring-primary/50")}>
                        {t.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={t.image} alt="" className="size-9 shrink-0 rounded object-cover" />
                        ) : (
                          <span className="size-9 shrink-0 rounded bg-muted" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{t.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{t.artist}</span>
                        </span>
                        <SoundtrackPlayer src={t.audio} size="sm" />
                        <button onClick={() => setTrack(t)} className={cn("shrink-0 rounded-full border px-3 py-1 text-xs font-semibold", track?.id === t.id ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60")}>
                          {track?.id === t.id ? <Check className="size-3.5" /> : "Use"}
                        </button>
                      </li>
                    ))}
                    {!tracks.length && <li className="p-3 text-center text-xs text-muted-foreground">No songs found. Try another word.</li>}
                  </ul>
                  <p className="text-[11px] text-muted-foreground">Free-to-use music from Audius and Jamendo, credited on your post.</p>
                </>
              ) : (
                <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">Music is almost ready. For now, clips keep their own sound.</p>
              )}
              {track && <audio ref={audio} src={track.audio} preload="auto" />}
            </div>

            {/* 4. Caption + post */}
            <textarea {...ownWords} value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 500))} placeholder="Add a caption" rows={2} className="w-full rounded-md border bg-background p-2 text-sm" />
            {error && <p className="text-xs text-destructive">{error}</p>}
            {signedIn ? (
              <Button onClick={post} disabled={pending} className="w-full">
                {pending ? "Posting…" : `Post your ${length}s clip to the Lobby`}
              </Button>
            ) : (
              <Button asChild className="w-full">
                <Link href="/login">Sign in to post your clip</Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
