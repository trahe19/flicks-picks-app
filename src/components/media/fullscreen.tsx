"use client";

import { useCallback, useEffect, useState, type CSSProperties, type RefObject } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@/lib/utils";

type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };

/**
 * Full screen for a player box. Uses the browser's real full screen where it exists; on iPhone
 * (which only allows it for plain <video>) the box fills the screen instead. Esc / the button exits.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false);
  const [faux, setFaux] = useState(false);
  // Held upright, the fill-the-screen mode turns the video sideways so it fills the phone.
  const [upright, setUpright] = useState(false);
  useEffect(() => {
    if (!faux) return;
    const check = () => setUpright(window.innerHeight > window.innerWidth);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [faux]);

  useEffect(() => {
    const onChange = () => {
      const d = document as FsDoc;
      const el = d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
      setNative(!!el && el === ref.current);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, [ref]);

  // The fill-the-screen fallback: Esc closes it, and the page behind doesn't scroll.
  useEffect(() => {
    if (!faux) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setFaux(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", key);
    };
  }, [faux]);

  const toggle = useCallback(async () => {
    const el = ref.current as FsEl | null;
    const d = document as FsDoc;
    if (native) {
      await (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
      return;
    }
    if (faux) return setFaux(false);
    if (!el) return;
    try {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      else throw new Error("no fullscreen");
      // Sideways on phones, where the browser allows it.
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      o?.lock?.("landscape").catch(() => {});
    } catch {
      setFaux(true);
    }
  }, [ref, native, faux]);

  const full = native || faux;
  const sideways = faux && upright;
  return {
    full,
    toggle,
    /** Classes for the player box: fills the screen in either mode. */
    boxClass: full
      ? sideways
        ? "!aspect-auto !rounded-none"
        : faux
          ? "!fixed !inset-0 !z-[200] !aspect-auto !rounded-none !h-[100dvh] !w-screen"
          : "!aspect-auto !rounded-none !h-full !w-full"
      : "",
    /** Inline style for the player box: on an upright phone, the video turned sideways to fill it. */
    boxStyle: sideways
      ? ({
          position: "fixed",
          top: 0,
          left: "100vw",
          width: "100dvh",
          height: "100vw",
          transform: "rotate(90deg)",
          transformOrigin: "top left",
          zIndex: 200,
        } satisfies CSSProperties)
      : undefined,
  };
}

/** The corner button that goes full screen (and back). Stops the tap from also playing/pausing. */
export function FullscreenButton({ full, onToggle, className }: { full: boolean; onToggle: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={full ? "Exit full screen" : "Full screen"}
      title={full ? "Exit full screen (Esc)" : "Full screen"}
      className={cn(
        "absolute z-30 flex size-9 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-black/80",
        full ? "right-4 top-4" : "bottom-3 right-3",
        className,
      )}
    >
      {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
    </button>
  );
}
