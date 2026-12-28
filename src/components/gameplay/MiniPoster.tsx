import Image from "next/image";
import { cn } from "@/lib/utils";
import { Film } from "lucide-react";

export function MiniPoster({ src, title, className }: { src: string | null; title: string; className?: string }) {
  return (
    <div className={cn("relative h-14 w-10 shrink-0 overflow-hidden rounded bg-muted", className)}>
      {src ? (
        <Image src={src} alt={title} fill sizes="40px" className="object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center text-muted-foreground/40"><Film className="size-4" /></div>
      )}
    </div>
  );
}

export function formatRelease(date: string | null): string {
  if (!date) return "Date TBA";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
