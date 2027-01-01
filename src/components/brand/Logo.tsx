import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The FlicksPicks wordmark (FLICKS / PICKS stacked, white), drawn by the team. `width` is its width
 * in px; the height follows (it's about 2.2× as wide as tall). `glow` adds a soft marquee light.
 * `variant` is kept for older call sites: the mark is always the stacked one.
 */
const RATIO = 1178 / 2576;

export function Logo({
  width = 120,
  glow = false,
  animate = false,
  priority = false,
  className = "",
}: {
  variant?: "stacked" | "wide";
  width?: number;
  glow?: boolean;
  animate?: boolean;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={width > 240 ? "/brand/wordmark-960.png" : "/brand/wordmark-480.png"}
      alt="FlicksPicks"
      width={width}
      height={Math.round(width * RATIO)}
      priority={priority}
      unoptimized
      className={cn("inline-block select-none", animate && "animate-logo-zoom", className)}
      style={glow ? { filter: "drop-shadow(0 0 24px oklch(0.64 0.245 25 / 0.35))" } : undefined}
    />
  );
}

/** The FP monogram (white lines), for small spots: footer, loading, badges. */
export function Monogram({ width = 40, className = "" }: { width?: number; className?: string }) {
  return <Image src="/brand/monogram-600.png" alt="" aria-hidden width={width} height={Math.round((width * 681) / 1206)} unoptimized className={cn("inline-block select-none", className)} />;
}

/** The popcorn mascot in its marquee frame: empty pages, 404, welcome moments. */
export function Mascot({ width = 280, open = false, className = "" }: { width?: number; open?: boolean; className?: string }) {
  return (
    <Image
      src={open ? "/brand/mascot-open.webp" : "/brand/mascot.webp"}
      alt="The FlicksPicks popcorn mascot"
      width={width}
      height={Math.round((width * 804) / 1206)}
      unoptimized
      className={cn("inline-block select-none rounded-2xl", className)}
    />
  );
}
