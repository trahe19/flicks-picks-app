/**
 * The site-wide backdrop (it started in the Arcade): a dark sky, a pink horizon glow, and a glowing
 * cyan floor grid that drifts toward you. Sits behind everything; content cards stay solid on top.
 */
export function SynthwaveBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#07060c]">
      <div className="absolute inset-x-0 top-[38%] h-64 bg-[radial-gradient(ellipse_at_center,rgba(255,64,160,0.22),transparent_65%)]" />
      <div className="absolute inset-x-[-50%] bottom-[-10%] h-[62%] [perspective:420px]">
        <div
          className="h-full w-full origin-bottom overflow-hidden opacity-[0.35]"
          style={{
            transform: "rotateX(62deg)",
            maskImage: "linear-gradient(to top, black 30%, transparent 95%)",
            WebkitMaskImage: "linear-gradient(to top, black 30%, transparent 95%)",
          }}
        >
          {/* Taller than its box by one square so the drift loops seamlessly; moved with transform so it stays smooth. */}
          <div
            className="synth-floor h-[calc(100%+56px)] w-full -translate-y-14"
            style={{
              backgroundImage:
                "linear-gradient(rgba(64,224,255,0.9) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(64,224,255,0.9) 1.5px, transparent 1.5px)",
              backgroundSize: "56px 56px",
            }}
          />
        </div>
      </div>
    </div>
  );
}
