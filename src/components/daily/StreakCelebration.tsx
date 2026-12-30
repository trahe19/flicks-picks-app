"use client";

import { useEffect, useState } from "react";
import { Film, X } from "lucide-react";
import { milestoneAt } from "@/utils/visit-streak";

/** A one-time note when your cinematic streak hits a milestone (3, 7, 14, 30… days). */
export function StreakCelebration({ days }: { days: number }) {
  const [show, setShow] = useState(false);
  const m = milestoneAt(days);
  useEffect(() => {
    if (!m) return;
    const key = `streak-celebrated:${days}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shown once per milestone on this device
    setShow(true);
    const t = setTimeout(() => setShow(false), 8000);
    return () => clearTimeout(t);
  }, [m, days]);
  if (!show || !m) return null;
  return (
    <div role="status" className="fixed inset-x-4 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-primary/40 bg-background px-4 py-3 shadow-2xl">
      <Film className="size-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-[family-name:var(--font-display)] text-lg font-semibold leading-tight">{m.name}</p>
        <p className="text-sm text-muted-foreground">{days} days in a row on FlicksPicks.</p>
      </div>
      <button type="button" onClick={() => setShow(false)} aria-label="Close" className="text-muted-foreground hover:text-foreground">
        <X className="size-4" />
      </button>
    </div>
  );
}
