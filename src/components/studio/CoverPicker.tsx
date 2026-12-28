"use client";

import { useState } from "react";
import { Check, ImageIcon, Loader2 } from "lucide-react";
import { segThumb } from "@/components/studio/thumb";
import type { EditSegment } from "@/services/studio.service";
import { cn } from "@/lib/utils";

/** Grab one frame of your own clip as a small JPEG. */
async function grabFrame(url: string, at: number): Promise<string | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const done = (x: string | null) => {
      v.removeAttribute("src");
      v.load();
      resolve(x);
    };
    const timer = setTimeout(() => done(null), 8000);
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(Math.max(0, at), Math.max(0, v.duration - 0.05));
    };
    v.onseeked = () => {
      clearTimeout(timer);
      try {
        const w = 640;
        const h = Math.round((w * (v.videoHeight || 360)) / (v.videoWidth || 640));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d")!.drawImage(v, 0, 0, w, h);
        let q = 0.82;
        let out = c.toDataURL("image/jpeg", q);
        while (out.length > 110_000 && q > 0.4) out = c.toDataURL("image/jpeg", (q -= 0.12));
        done(out.length < 120_000 ? out : null);
      } catch {
        done(null);
      }
    };
    v.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    v.src = url;
  });
}

/**
 * Pick the picture the Lobby shows for your edit: any of your clips' pictures, other moments
 * YouTube offers for a trailer, or (for your own clips) the exact frame at the playhead.
 */
export function CoverPicker({ segments, time, cover, onPick }: { segments: EditSegment[]; time: number; cover: string | null; onPick: (c: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!segments.length) return null;

  const options: string[] = [];
  const seen = new Set<string>();
  const add = (u: string) => {
    if (!seen.has(u)) {
      seen.add(u);
      options.push(u);
    }
  };
  for (const s of segments) {
    add(segThumb(s));
    if (!s.kind || s.kind === "youtube") for (const n of ["hq1", "hq2", "hq3"]) add(`https://i.ytimg.com/vi/${s.key}/${n}.jpg`);
  }

  // The clip under the playhead, and where in it.
  let acc = 0;
  let here: { s: EditSegment; at: number } | null = null;
  for (const s of segments) {
    const len = (s.end - s.start) / s.speed;
    if (time < acc + len || s === segments.at(-1)) {
      here = { s, at: s.start + (time - acc) * s.speed };
      break;
    }
    acc += len;
  }
  const canGrab = here?.s.kind === "upload" && !!here.s.url;

  const shown = cover ?? segThumb(segments[0]);
  return (
    <div className="rounded-xl border p-2">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 text-left">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shown} alt="" className="h-10 w-16 shrink-0 rounded-md object-cover ring-1 ring-white/10" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Cover</span>
          <span className="block truncate text-xs text-muted-foreground">{cover ? "Your pick" : "First clip"} · what the Lobby shows before it plays</span>
        </span>
        <span className="text-xs font-semibold text-primary">{open ? "Done" : "Change"}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {canGrab && (
            <button
              type="button"
              disabled={grabbing}
              onClick={async () => {
                if (!here?.s.url) return;
                setGrabbing(true);
                setErr(null);
                const f = await grabFrame(here.s.url, here.at);
                setGrabbing(false);
                if (f) onPick(f);
                else setErr("Couldn't grab that frame. Try a moment later in the clip.");
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/15"
            >
              {grabbing ? <Loader2 className="size-4 animate-spin" /> : <ImageIcon className="size-4" />} Use the frame at the playhead
            </button>
          )}
          {err && <p className="text-xs text-destructive">{err}</p>}
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {options.map((u) => {
              const on = (cover ?? segThumb(segments[0])) === u;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => onPick(u === segThumb(segments[0]) ? null : u)}
                  className={cn("relative aspect-video overflow-hidden rounded-md ring-2", on ? "ring-primary" : "ring-transparent hover:ring-white/30")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="" loading="lazy" className="size-full object-cover" onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = "none")} />
                  {on && (
                    <span className="absolute right-1 top-1 rounded-full bg-primary p-0.5 text-primary-foreground">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              );
            })}
            {cover?.startsWith("data:") && (
              <button type="button" className="relative aspect-video overflow-hidden rounded-md ring-2 ring-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cover} alt="" className="size-full object-cover" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
