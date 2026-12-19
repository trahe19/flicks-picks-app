"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { uploadAvatarAction } from "@/app/actions/avatar";

const SIZE = 512; // square output, keeps uploads small (~50–150 KB)

/** Center-crops to a square and shrinks to 512px JPEG in the browser. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't read that photo.");
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    SIZE,
    SIZE,
  );
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that photo."))), "image/jpeg", 0.85),
  );
}

export function AvatarUploader({ src, initials }: { src: string | null; initials: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(src);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    startTransition(async () => {
      try {
        const blob = await toSquareJpeg(file);
        const local = URL.createObjectURL(blob);
        setPreview(local);
        const fd = new FormData();
        fd.append("photo", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
        const res = await uploadAvatarAction(fd);
        if (res.error) {
          setError(res.error);
          setPreview(src);
        } else if (res.url) {
          setPreview(res.url);
        }
        URL.revokeObjectURL(local);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed.");
        setPreview(src);
      }
    });
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={pending}
        className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label="Change profile photo"
      >
        <Avatar className="size-16">
          <AvatarImage src={preview ?? undefined} className="object-cover" />
          <AvatarFallback className="text-xl">{initials}</AvatarFallback>
        </Avatar>
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {pending ? <Loader2 className="size-5 animate-spin text-white" /> : <Camera className="size-5 text-white" />}
        </span>
        <span className="absolute -bottom-0.5 -right-0.5 flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground">
          <Camera className="size-3" />
        </span>
      </button>
      {/* accept="image/*" lets phones offer Photo Library and Take Photo */}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
      <span className="text-[11px] text-muted-foreground">{pending ? "Uploading…" : "Change photo"}</span>
      {error && <span className="max-w-32 text-center text-[11px] text-destructive">{error}</span>}
    </div>
  );
}
