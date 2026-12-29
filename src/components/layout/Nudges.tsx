"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { nudgesAction } from "@/app/actions/nudges";
import type { Nudge } from "@/services/nudges.service";

export const NUDGES_OFF_KEY = "fp-nudges-off";
const SNOOZE_KEY = "fp-nudges-snoozed";
const SHOWN_KEY = "fp-nudge-shown-at";
/** "Not now" hides that suggestion for two weeks; one you just saw stays away at least a week. */
const SNOOZE_DAYS = 14;
const SEEN_DAYS = 7;
/** At most one suggestion a day, so it never nags. */
const GAP_MS = 24 * 3600_000;
/** Only after you've been on a page a while (not the moment you arrive)… */
const DELAY_MS = 20_000;
/** …and it slips away by itself if you leave it be. */
const SHOW_MS = 12_000;

const read = <T,>(k: string, d: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? d;
  } catch {
    return d;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage blocked */
  }
};

/**
 * A small card that suggests something you haven't done yet (turn on phone notifications, pick your
 * top 4…) with a button that takes you there. "Not now" hides that one for a few days; "Turn off
 * suggestions" stops them (switch back on from your profile).
 */
export function Nudges() {
  const path = usePathname();
  const [nudge, setNudge] = useState<Nudge | null>(null);

  useEffect(() => {
    if (read(NUDGES_OFF_KEY, false)) return;
    if (Date.now() - read(SHOWN_KEY, 0) < GAP_MS) return;
    // Not while you're making something (Studio, lists), signing in or onboarding.
    if (/^\/(studio|make|login|signup|auth|onboarding)/.test(path)) return;
    // Nor in a draft room, where a pop-up can cover the pick you're about to make.
    if (/^\/guilds\/[^/]+\/draft/.test(path)) return;
    const t = setTimeout(async () => {
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const list = await nudgesAction(today).catch(() => [] as Nudge[]);
      const snoozed = read<Record<string, number>>(SNOOZE_KEY, {});
      // Skip ones you're already on the page for, and ones you snoozed.
      const pick = list.find((n) => (snoozed[n.key] ?? 0) < Date.now() && !path.startsWith(n.href.split("#")[0] === "/" ? "/~" : n.href.split("#")[0]));
      if (!pick) return;
      write(SHOWN_KEY, Date.now());
      write(SNOOZE_KEY, { ...snoozed, [pick.key]: Date.now() + SEEN_DAYS * 86_400_000 });
      setNudge(pick);
    }, DELAY_MS);
    return () => clearTimeout(t);
  }, [path]);

  useEffect(() => {
    if (!nudge) return;
    const t = setTimeout(() => setNudge(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [nudge]);

  if (!nudge) return null;
  const snooze = () => {
    write(SNOOZE_KEY, { ...read<Record<string, number>>(SNOOZE_KEY, {}), [nudge.key]: Date.now() + SNOOZE_DAYS * 86_400_000 });
    setNudge(null);
  };
  return (
    <div role="dialog" aria-label="Suggestion" className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-3 right-3 z-[90] mx-auto max-w-sm animate-in fade-in slide-in-from-bottom-4 rounded-2xl border bg-card/95 p-4 shadow-2xl backdrop-blur sm:bottom-5 sm:left-5 sm:right-auto sm:mx-0">
      <button onClick={snooze} aria-label="Close" className="absolute right-2.5 top-2.5 rounded-full p-1 text-muted-foreground hover:text-foreground">
        <X className="size-4" />
      </button>
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
        <Sparkles className="size-3.5" /> Suggested for you
      </p>
      <p className="mt-1 pr-5 font-semibold">{nudge.title}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{nudge.body}</p>
      <div className="mt-3 flex items-center gap-2">
        <Link href={nudge.href} onClick={() => setNudge(null)} className="rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
          {nudge.cta}
        </Link>
        <button onClick={snooze} className="rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground">
          Not now
        </button>
        <button
          onClick={() => {
            write(NUDGES_OFF_KEY, true);
            setNudge(null);
          }}
          className="ml-auto text-[11px] text-muted-foreground underline-offset-2 hover:underline"
        >
          Turn off suggestions
        </button>
      </div>
    </div>
  );
}

/** Profile setting: suggestions on or off (they're stored on this device). */
export function NudgeSetting() {
  const [off, setOff] = useState<boolean | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setOff(read(NUDGES_OFF_KEY, false)), 0);
    return () => clearTimeout(t);
  }, []);
  if (off === null) return null;
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border p-4">
      <span>
        <span className="block text-sm font-medium">Suggestions</span>
        <span className="block text-xs text-muted-foreground">Now and then, a tip for something you haven&apos;t tried yet, like phone notifications or your top 4.</span>
      </span>
      <input
        type="checkbox"
        checked={!off}
        onChange={(e) => {
          write(NUDGES_OFF_KEY, !e.target.checked);
          if (e.target.checked) write(SHOWN_KEY, 0);
          setOff(!e.target.checked);
        }}
        className="size-5 accent-[var(--primary)]"
      />
    </label>
  );
}
