import Image from "next/image";
import { LOGO_SRC } from "@/content/site";

/** The FlicksPicks wordmark (retro neon). 320×213, transparent background. */
export function Logo({ width = 120, className = "", priority = false }: { width?: number; className?: string; priority?: boolean }) {
  return (
    <Image
      src={LOGO_SRC}
      alt="FlicksPicks"
      width={width}
      height={Math.round((width * 213) / 320)}
      priority={priority}
      className={className}
    />
  );
}
