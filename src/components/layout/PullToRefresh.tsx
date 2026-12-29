"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

const READY = 50; // how far the spinner has to come down to refresh (about a 100px swipe)
const MAX = 110;

/**
 * Swipe down from the top of any page to refresh it (like Instagram): reloads the page's data in
 * place, so what you typed or where you were stays put. Touch screens only. Anything inside an
 * element marked data-no-pull (a timeline you drag, a map) doesn't start a pull.
 */
export function PullToRefresh() {
  const router = useRouter();
  const qc = useQueryClient();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<{ y: number; x: number } | null>(null);
  const pulling = useRef(false);
  const amount = useRef(0);

  useEffect(() => {
    const atTop = () => (document.scrollingElement?.scrollTop ?? window.scrollY) <= 0;
    const onStart = (e: TouchEvent) => {
      if (busy || e.touches.length !== 1 || !atTop()) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("[data-no-pull], input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
      pulling.current = false;
    };
    const onMove = (e: TouchEvent) => {
      const s = start.current;
      if (!s) return;
      const dy = e.touches[0].clientY - s.y;
      const dx = Math.abs(e.touches[0].clientX - s.x);
      if (!pulling.current) {
        // Only a clearly downward drag from the very top counts.
        if (dy < 8 || dx > dy || !atTop()) {
          if (dy < -4 || dx > 12) start.current = null;
          return;
        }
        pulling.current = true;
      }
      e.preventDefault();
      // Resistance: the further you pull, the slower it moves.
      amount.current = Math.min(MAX, dy * 0.5);
      setPull(amount.current);
    };
    const onEnd = () => {
      const was = pulling.current;
      start.current = null;
      pulling.current = false;
      if (!was) return;
      if (amount.current >= READY) {
        setBusy(true);
        setPull(56);
        router.refresh();
        void qc.invalidateQueries();
        window.dispatchEvent(new Event("fp:refresh"));
        setTimeout(() => {
          setBusy(false);
          setPull(0);
        }, 900);
      } else setPull(0);
      amount.current = 0;
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [busy, router, qc]);

  if (!pull && !busy) return null;
  const ready = pull >= READY;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[100] flex justify-center" style={{ transform: `translateY(${Math.max(0, pull - 28)}px)`, transition: busy ? "transform 200ms" : "none" }}>
      <span className="mt-2 flex size-9 items-center justify-center rounded-full bg-card shadow-lg ring-1 ring-white/10">
        <RefreshCw className={cn("size-4 text-primary transition", busy && "animate-spin")} style={{ transform: busy ? undefined : `rotate(${pull * 3}deg)`, opacity: ready || busy ? 1 : 0.6 }} />
      </span>
    </div>
  );
}
