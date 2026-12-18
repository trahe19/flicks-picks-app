import Image from "next/image";
import { cn } from "@/lib/utils";
import { LOGO } from "@/content/site";

/**
 * The FlicksPicks wordmark, matching flickspicks.com: retro striped lettering in white
 * with a cyan neon glow.
 *  - "stacked": FLICKS / PICKS on two lines (hero, About)
 *  - "wide": one line (header, footer, watermarks)
 * `glow` adds the strong neon halo used on the live site's hero; `animate` adds its zoom-in.
 */
export function Logo({
  variant = "wide",
  width = 120,
  glow = false,
  animate = false,
  className = "",
  priority = false,
}: {
  variant?: "stacked" | "wide";
  width?: number;
  glow?: boolean;
  animate?: boolean;
  className?: string;
  priority?: boolean;
}) {
  const src = LOGO[variant];
  return (
    <Image
      src={src.path}
      alt="FlicksPicks"
      width={width}
      height={Math.round((width * src.height) / src.width)}
      priority={priority}
      className={cn(
        glow
          ? "drop-shadow-[0_0_40px_rgba(0,255,255,0.75)]"
          : "drop-shadow-[0_0_10px_rgba(0,255,255,0.45)]",
        animate && "animate-logo-zoom",
        className
      )}
    />
  );
}
