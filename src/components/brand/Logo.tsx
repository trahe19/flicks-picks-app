import localFont from "next/font/local";
import { cn } from "@/lib/utils";

/**
 * FlicksPicks wordmark: "FLICKSPICKS" set in Cinzel (the classic movie-poster
 * capitals), white, with an optional soft marquee glow. Font files are bundled (OFL license in
 * src/fonts) so it renders the same everywhere.
 *  - "stacked": FLICKS / PICKS on two lines (hero, About)
 *  - "wide": one line (header, footer, watermarks)
 * `width` is the wordmark's approximate width in px.
 */
const cinzel = localFont({
  src: [
    { path: "../../fonts/cinzel-latin-700-normal.woff2", weight: "700" },
    { path: "../../fonts/cinzel-latin-900-normal.woff2", weight: "900" },
  ],
  display: "swap",
});

export function Logo({
  variant = "wide",
  width = 120,
  glow = false,
  animate = false,
  className = "",
}: {
  variant?: "stacked" | "wide";
  width?: number;
  glow?: boolean;
  animate?: boolean;
  className?: string;
  priority?: boolean;
}) {
  // Cinzel caps run ~0.78em wide each: 11 letters on one line, 6 on the widest stacked line.
  const fontSize = variant === "wide" ? width / 8.6 : width / 4.9;
  return (
    <span
      role="img"
      aria-label="FlicksPicks"
      className={cn(
        cinzel.className,
        "inline-block select-none text-center font-black uppercase leading-[0.95] tracking-[0.08em] text-white",
        animate && "animate-logo-zoom",
        className
      )}
      style={{
        fontSize,
        // Soft warm marquee light instead of neon.
        textShadow: glow ? "0 0 32px oklch(0.82 0.14 78 / 0.35), 0 2px 0 oklch(0 0 0 / 0.4)" : "none",
      }}
    >
      {variant === "stacked" ? (
        <>
          Flicks
          <br />
          Picks
        </>
      ) : (
        "FlicksPicks"
      )}
    </span>
  );
}
