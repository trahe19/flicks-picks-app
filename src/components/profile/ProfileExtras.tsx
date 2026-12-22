"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { privacyAction, topFourAction } from "@/app/actions/library";

export function PrivacyToggle({ initial }: { initial: boolean }) {
  const [isPublic, setPublic] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
      <div>
        <p className="text-sm font-medium">{isPublic ? "Public profile" : "Friends only"}</p>
        <p className="text-xs text-muted-foreground">
          {isPublic
            ? "Anyone can see your ratings, Top Four, watchlist and trophy case, and like or comment on your ratings."
            : "Only friends (people you follow who follow you back) can see your profile, ratings and comments. Your ratings still count toward FlicksPicks scores."}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await privacyAction(!isPublic);
            if (!r.error) setPublic(!isPublic);
          })
        }
      >
        {isPublic ? "Make friends only" : "Make public"}
      </Button>
    </div>
  );
}

export function TopFourPicker({ options, initial }: { options: Array<{ id: string; title: string }>; initial: Array<string | null> }) {
  const [picks, setPicks] = useState<Array<string | null>>(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div id="top-four" className="space-y-3 rounded-xl border p-4">
      <div>
        <p className="text-sm font-medium">Top four</p>
        <p className="text-xs text-muted-foreground">Your four all-time favorites, pinned to the top of your profile. Pick from movies you&apos;ve rated.</p>
      </div>
      {options.length === 0 ? (
        <p className="text-sm text-muted-foreground">Rate a few movies first (tap Log in the header).</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <select
              key={i}
              value={picks[i] ?? ""}
              onChange={(e) => setPicks((p) => p.map((x, j) => (j === i ? e.target.value || null : x)))}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="">#{i + 1}: none</option>
              {/* Each movie can only fill one slot. */}
              {options
                .filter((o) => o.id === picks[i] || !picks.some((p, j) => j !== i && p === o.id))
                .map((o) => (
                  <option key={o.id} value={o.id}>{o.title}</option>
                ))}
            </select>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          disabled={pending || options.length === 0}
          onClick={() =>
            start(async () => {
              const r = await topFourAction(picks);
              setMsg(r.error ?? "Saved.");
            })
          }
        >
          Save top four
        </Button>
        {msg && <span className="text-xs text-muted-foreground">{msg}</span>}
      </div>
    </div>
  );
}
