"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The homepage poster strip. It drifts left → right on its own, but it's a real scroller:
 * swipe or trackpad-scroll it yourself, and it picks back up a moment after you let go.
 * Holds still while a poster is hovered, focused or showing its detail card.
 * The track holds the list twice, so the scroll position wraps with no visible jump.
 */
export function MarqueeScroller({ secondsPerCopy, className, children }: { secondsPerCopy: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let pos = 0;
    let started = false;
    let touching = false;
    let hovering = false;
    let resumeAt = 0;
    let last = performance.now();
    let frame = 0;

    const half = () => el.scrollWidth / 2;
    const held = () => touching || hovering || el.matches(":focus-within") || !!el.querySelector("[data-active]");
    const wrap = () => {
      const h = half();
      if (h <= 0) return;
      if (el.scrollLeft <= 1) el.scrollLeft += h;
      else if (el.scrollLeft >= h * 2 - el.clientWidth - 1) el.scrollLeft -= h;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const h = half();
      if (h > 0) {
        if (!started) {
          el.scrollLeft = h;
          pos = h;
          started = true;
        }
        if (held() || now < resumeAt) {
          pos = el.scrollLeft; // follow the person's own scrolling
        } else {
          pos -= (h / secondsPerCopy) * dt; // posters move left → right
          if (pos <= 0) pos += h;
          el.scrollLeft = pos;
        }
      }
      frame = requestAnimationFrame(tick);
    };

    const pause = (ms: number) => (resumeAt = performance.now() + ms);
    const onTouchStart = () => (touching = true);
    const onTouchEnd = () => {
      touching = false;
      pause(1200); // let a flick's momentum settle first
    };
    const onScroll = () => {
      if (touching || hovering || performance.now() < resumeAt) {
        wrap();
        if (!touching) pause(900);
      }
    };
    const onEnter = (e: PointerEvent) => e.pointerType === "mouse" && (hovering = true);
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      hovering = false;
      pause(300);
    };
    const onWheel = () => pause(900);

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("wheel", onWheel, { passive: true });
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("wheel", onWheel);
    };
  }, [secondsPerCopy]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
