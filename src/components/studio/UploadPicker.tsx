"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrimBar } from "@/components/studio/TrimBar";
import { createClient } from "@/lib/supabase/client";
import { myIdAction } from "@/app/actions/recast";
import type { EditSegment } from "@/services/studio.service";

const MAX_BYTES = 50 * 1024 * 1024;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** A small JPEG of one frame, for the timeline and drafts. */
function grabFrame(v: HTMLVideoElement): string | undefined {
  try {
    const w = 320;
    const h = Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * w) || 180;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(v, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.7);
  } catch {
    return undefined;
  }
}

/**
 * Use your own video: pick a file, trim it, add it. It uploads to your Studio folder the first
 * time you add it (up to 50 MB), and plays in our own player, so no YouTube title or logo.
 */
export function UploadPicker({ signedIn, maxLength, onAdd }: { signedIn: boolean; maxLength: number; onAdd: (s: EditSegment) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [inT, setIn] = useState(0);
  const [outT, setOut] = useState(4);
  const [speed, setSpeed] = useState(1);
  const [thumb, setThumb] = useState<string | undefined>(undefined);
  const [uploaded, setUploaded] = useState<{ name: string; url: string; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  if (!signedIn)
    return (
      <p className="rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">
        <Link href="/login?next=/studio" className="font-medium text-primary hover:underline">Sign in</Link> to use your own video clips.
      </p>
    );

  const pick = (f: File | null) => {
    setError(null);
    if (!f) return;
    if (!f.type.startsWith("video/")) return setError("That isn't a video file.");
    if (f.size > MAX_BYTES) return setError("That video is over 50 MB. Trim it on your phone first, or export a shorter or smaller version.");
    if (src) URL.revokeObjectURL(src);
    setFile(f);
    setSrc(URL.createObjectURL(f));
    setUploaded(null);
    setIn(0);
    setOut(4);
    setThumb(undefined);
  };

  const add = async () => {
    if (!file || !src) return;
    setBusy(true);
    setError(null);
    try {
      let up = uploaded;
      if (!up || up.name !== file.name) {
        const uid = await myIdAction();
        if (!uid) throw new Error("Sign in to upload.");
        const id = crypto.randomUUID();
        const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "mp4";
        const path = `${uid}/${id}.${ext}`;
        const supabase = createClient();
        const res = await supabase.storage.from("studio-video").upload(path, file, { contentType: file.type, upsert: false });
        if (res.error) throw new Error(`Couldn't upload: ${res.error.message}`);
        up = { name: file.name, url: supabase.storage.from("studio-video").getPublicUrl(path).data.publicUrl, id };
        setUploaded(up);
      }
      const end = Math.max(outT, inT + 0.5);
      onAdd({
        tmdb_id: 0,
        movie_title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "My clip",
        key: `upload:${up.id}`,
        start: r1(inT),
        end: r1(end),
        speed,
        kind: "upload",
        url: up.url,
        thumb,
        dur: duration || undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't add that clip.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground hover:border-primary/60 hover:text-foreground">
        <Upload className="size-4" /> {file ? `Change video (${file.name.slice(0, 28)})` : "Choose a video from your device"}
        <input type="file" accept="video/*" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
      </label>
      <p className="text-[11px] text-muted-foreground">Up to 50 MB. Only use videos you made or have the right to share.</p>
      {src && (
        <>
          <video
            ref={video}
            src={src}
            playsInline
            controls
            className="aspect-video w-full rounded-lg bg-black"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              setDuration(d);
              setOut(Math.min(d, Math.max(1, Math.min(4, d))));
              e.currentTarget.currentTime = Math.min(0.5, d / 2);
            }}
            onSeeked={(e) => {
              if (!thumb) setThumb(grabFrame(e.currentTarget));
            }}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          />
          {duration > 0 && (
            <TrimBar
              duration={duration}
              start={inT}
              end={outT}
              playhead={time}
              maxLength={maxLength}
              onChange={(a, b) => {
                setIn(a);
                setOut(b);
              }}
              onSeek={(t) => {
                if (video.current) video.current.currentTime = t;
                setTime(t);
              }}
            />
          )}
          <div className="flex items-center gap-2">
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded-md border bg-background px-2 py-1.5 text-xs" aria-label="Speed">
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => (
                <option key={v} value={v}>{v}x</option>
              ))}
            </select>
            <Button size="sm" className="flex-1 gap-1" disabled={busy} onClick={add}>
              <Plus className="size-4" /> {busy ? (uploaded ? "Adding…" : "Uploading…") : `Add ${r1((Math.max(outT, inT + 0.5) - inT) / speed)}s to timeline`}
            </Button>
          </div>
        </>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
