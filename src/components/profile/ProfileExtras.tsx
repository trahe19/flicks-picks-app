"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { autoplayAction, privacyAction, searchCatalogMoviesAction, themeAction, themeTrackAction, topFourAction } from "@/app/actions/library";
import { SongList } from "@/components/ratings/SongList";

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
export function MusicSettings({
  initialAutoplay,
  initialTheme,
  numberOne,
  initialSong = null,
}: {
  initialAutoplay: boolean;
  initialTheme: { id: string; title: string } | null;
  numberOne: { id: string; title: string } | null;
  initialSong?: string | null;
}) {
  const [autoplay, setAuto] = useState(initialAutoplay);
  const [theme, setTheme] = useState(initialTheme);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Array<{ id: string; title: string; year: string | null; poster: string | null }>>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [song, setSong] = useState<string | null>(initialSong);
  const themeMovie = theme ?? numberOne;

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      searchCatalogMoviesAction(q).then(setHits);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const save = (pick: { id: string; title: string } | null) =>
    start(async () => {
      const r = await themeAction(pick?.id ?? null);
      if (r.error) return setMsg(r.error);
      if (r.found === false) return setMsg(`Apple Music doesn't have a soundtrack for ${pick?.title ?? "that movie"}. Try another one.`);
      setTheme(pick);
      setSong(null);
      setQ("");
      setHits([]);
      setMsg(pick ? "Saved. Visit your profile to hear it." : "Done. Your No. 1 plays now.");
    });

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
        <p className="text-xs text-muted-foreground">
          The soundtrack that plays when people visit your profile.{" "}
          {theme ? (
            <>
              Now: <b className="text-foreground">{theme.title}</b>.{" "}
              <button onClick={() => save(null)} className="text-primary hover:underline" disabled={pending}>Use my No. 1 instead</button>
            </>
          ) : numberOne ? (
            <>Right now it plays your No. 1, <b className="text-foreground">{numberOne.title}</b>. Search to pick something else.</>
          ) : (
            "Search any movie, or pick a No. 1 in your Top Four and it'll play that."
          )}
        </p>
        <div className="relative">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any movie" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          {q.trim().length >= 2 && hits.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-md border bg-popover p-1 shadow-xl">
              {hits.map((h) => (
                <li key={h.id}>
                  <button disabled={pending} onClick={() => save({ id: h.id, title: h.title })} className="flex w-full items-center gap-2 rounded p-1.5 text-left text-sm hover:bg-accent">
                    {h.poster ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={h.poster} alt="" className="h-12 w-8 shrink-0 rounded object-cover" />
                    ) : (
                      <span className="h-12 w-8 shrink-0 rounded bg-muted" />
                    )}
                    <span className="min-w-0 truncate">{h.title} {h.year && <span className="text-muted-foreground">({h.year})</span>}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {themeMovie && (
          <div className="space-y-1 pt-1">
            <p className="text-xs font-medium">Pick the song from {themeMovie.title}</p>
            <SongList
              key={themeMovie.id}
              movieId={themeMovie.id}
              selected={song}
              onPick={(s) =>
                start(async () => {
                  const r = await themeTrackAction(themeMovie.id, s);
                  if (r.error) return setMsg(r.error);
                  setSong(s.preview);
                  setMsg(`Your profile now plays "${s.name}".`);
                })
              }
            />
          </div>
        )}
        {pending && <p className="text-xs text-muted-foreground">Saving…</p>}
        {msg && !pending && <p className="text-xs text-muted-foreground">{msg}</p>}
      </div>
    </div>
  );
}
