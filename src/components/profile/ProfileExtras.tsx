"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { autoplayAction, privacyAction, themeAction, topFourAction } from "@/app/actions/library";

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
        <p className="text-xs text-muted-foreground">Your four all-time favorites, pinned to the top of your profile. No. 1 gets the crown. Pick from movies you&apos;ve rated.</p>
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
              <option value="">{i === 0 ? "👑 No. 1" : `#${i + 1}`}: none</option>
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

/** Music: soundtracks that play by themselves on movie pages and profiles, and your profile theme. */
export function MusicSettings({ initialAutoplay, initialTheme, options }: { initialAutoplay: boolean; initialTheme: string | null; options: Array<{ id: string; title: string }> }) {
  const [autoplay, setAuto] = useState(initialAutoplay);
  const [theme, setTheme] = useState<string | null>(initialTheme);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div id="music" className="space-y-4 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium">Autoplay soundtracks</p>
          <p className="text-xs text-muted-foreground">
            {autoplay ? "On: a movie's soundtrack, and people's profile themes, start playing when you open them." : "Off: nothing plays until you press play."}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await autoplayAction(!autoplay);
              if (!r.error) setAuto(!autoplay);
            })
          }
        >
          {autoplay ? "Turn off" : "Turn on"}
        </Button>
      </div>
      <div className="space-y-2 border-t pt-4">
        <p className="text-sm font-medium">Your profile theme</p>
        <p className="text-xs text-muted-foreground">Pick a movie whose soundtrack or score plays when people visit your profile.</p>
        <div className="flex flex-wrap items-center gap-2">
          <select value={theme ?? ""} onChange={(e) => setTheme(e.target.value || null)} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm">
            <option value="">No theme</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>{o.title}</option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={pending || theme === initialTheme}
            onClick={() =>
              start(async () => {
                const r = await themeAction(theme);
                setMsg(r.error ?? (r.found === false ? "Saved, but we couldn't find that soundtrack on Apple Music. Try another movie." : "Saved."));
              })
            }
          >
            Save theme
          </Button>
        </div>
        {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
      </div>
    </div>
  );
}
