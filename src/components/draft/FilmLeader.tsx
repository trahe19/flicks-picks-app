"use client";

import { useEffect, useState } from "react";

/**
 * The old film-leader countdown (8 … 1, a sweep around the circle), then "Lights. Camera. Draft!".
 * Plays once per draft on this device when the draft opens; a tap skips it.
 */
/** One number per second, like a real leader. */
const STEP_MS = 1000;
/** "Lights.", "Camera.", "Draft!" land a second apart. */
const WORD_MS = 1000;
const NUMBERS = [8, 7, 6, 5, 4, 3, 2, 1];

export function FilmLeader({ draftId, show }: { draftId: string; show: boolean }) {
  const key = `film-leader:${draftId}`;
  const [phase, setPhase] = useState<"off" | number | "title">("off");

  useEffect(() => {
    if (!show) return;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      /* private mode: just play it */
    }
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];
    if (calm) {
      timers.push(window.setTimeout(() => setPhase("title"), 0));
      timers.push(window.setTimeout(() => setPhase("off"), WORD_MS * 3 + 300));
    } else {
      NUMBERS.forEach((n, i) => timers.push(window.setTimeout(() => setPhase(n), i * STEP_MS)));
      timers.push(window.setTimeout(() => setPhase("title"), NUMBERS.length * STEP_MS));
      timers.push(window.setTimeout(() => setPhase("off"), NUMBERS.length * STEP_MS + WORD_MS * 3 + 300));
    }
    return () => timers.forEach(clearTimeout);
  }, [show, key]);

  if (phase === "off") return null;
  return (
    <button
      type="button"
      onClick={() => setPhase("off")}
      aria-label="Skip the countdown"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#8d8a84] text-[#141210]"
      style={{ backgroundImage: "radial-gradient(ellipse at center, #a7a39b 0%, #77736c 70%, #4d4a45 100%)" }}
    >
      {/* Film grain and the leader's crosshair */}
      <span aria-hidden className="absolute inset-0 opacity-25 mix-blend-multiply [background-image:repeating-radial-gradient(circle_at_30%_40%,#000_0_1px,transparent_1px_3px)]" />
      <span aria-hidden className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-black/70" />
      <span aria-hidden className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-black/70" />
      {typeof phase === "number" ? (
        <>
          <span aria-hidden className="absolute size-[min(78vw,78vh)] rounded-full border-[6px] border-white/80" />
          <span aria-hidden className="absolute size-[min(66vw,66vh)] rounded-full border-[3px] border-white/60" />
          {/* The sweep: a shaded wedge that turns once per number */}
          <span
            key={phase}
            aria-hidden
            className="absolute size-[min(66vw,66vh)] rounded-full"
            style={{ background: "conic-gradient(from 0deg, rgba(0,0,0,0.35) 0deg, rgba(0,0,0,0.35) var(--a), transparent var(--a))", animation: `leader-sweep ${STEP_MS}ms linear forwards` }}
          />
          <span key={`n${phase}`} className="relative font-[family-name:var(--font-display)] text-[min(48vw,48vh)] font-semibold leading-none">
            {phase}
          </span>
        </>
      ) : (
        <span className="relative space-y-1 text-center font-mono text-4xl font-bold uppercase tracking-wide sm:text-6xl">
          <span className="block animate-[leader-in_300ms_ease-out_both]">Lights.</span>
          <span className="block animate-[leader-in_300ms_ease-out_both]" style={{ animationDelay: `${WORD_MS}ms` }}>Camera.</span>
          <span className="block animate-[leader-in_300ms_ease-out_both]" style={{ animationDelay: `${WORD_MS * 2}ms` }}>Draft!</span>
        </span>
      )}
      <style>{`
        @property --a { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
        @keyframes leader-sweep { from { --a: 0deg } to { --a: 360deg } }
        @keyframes leader-in { from { opacity: 0; transform: scale(1.15) } to { opacity: 1; transform: none } }
      `}</style>
    </button>
  );
}
