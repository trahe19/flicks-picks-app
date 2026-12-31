/**
 * The Arcade's own look: 80s synthwave. A glowing perspective grid fades in from the bottom of the
 * screen behind every game, and titles use the striped Monoton face. The rest of the site keeps
 * the warm charcoal and gold.
 */
export default function ArcadeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="arcade-scope relative isolate">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#07060c]">
        {/* Horizon glow */}
        <div className="absolute inset-x-0 top-[38%] h-64 bg-[radial-gradient(ellipse_at_center,rgba(255,64,160,0.22),transparent_65%)]" />
        {/* The floor grid, tilted away toward the horizon */}
        <div className="absolute inset-x-[-50%] bottom-[-10%] h-[62%] [perspective:420px]">
          <div
            className="arcade-floor h-full w-full origin-bottom opacity-[0.35]"
            style={{
              transform: "rotateX(62deg)",
              backgroundImage:
                "linear-gradient(rgba(64,224,255,0.9) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(64,224,255,0.9) 1.5px, transparent 1.5px)",
              backgroundSize: "56px 56px",
              maskImage: "linear-gradient(to top, black 30%, transparent 95%)",
              WebkitMaskImage: "linear-gradient(to top, black 30%, transparent 95%)",
            }}
          />
        </div>
      </div>
      <style>{`
        .arcade-floor { animation: arcade-scroll 2.4s linear infinite; }
        @keyframes arcade-scroll { from { background-position: 0 0 } to { background-position: 0 56px } }
        @media (prefers-reduced-motion: reduce) { .arcade-floor { animation: none } }
      `}</style>
      {children}
    </div>
  );
}
