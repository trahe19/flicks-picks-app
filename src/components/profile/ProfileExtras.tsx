"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { autoplayAction, privacyAction, searchCatalogMoviesAction, themeSongsAction, topFourAction } from "@/app/actions/library";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { MAX_THEME_SONGS, type ThemeSong } from "@/utils/theme-songs";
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

/** Music: autoplay on movie pages and profiles, and your profile soundtrack (a playlist of movie songs). */
export function MusicSettings({
  initialAutoplay,
  initialSongs,
  numberOne,
}: {
  initialAutoplay: boolean;
  initialSongs: ThemeSong[];
  numberOne: { id: string; title: string } | null;
}) {
  const [autoplay, setAuto] = useState(initialAutoplay);
  const [songs, setSongs] = useState<ThemeSong[]>(initialSongs);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Array<{ id: string; title: string; year: string | null; poster: string | null }>>([]);
  const [browsing, setBrowsing] = useState<{ id: string; title: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      searchCatalogMoviesAction(q).then(setHits);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  // Save the whole list after every change (optimistic; rolls back if the save fails).
  const save = (next: ThemeSong[], note?: string) => {
    const before = songs;
    setSongs(next);
    start(async () => {
      const r = await themeSongsAction(next);
      if (r.error) {
        setSongs(before);
        return setMsg(r.error);
      }
      if (r.songs) setSongs(r.songs);
      setMsg(note ?? null);
    });
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= songs.length) return;
    const next = songs.slice();
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };
  const added = new Set(songs.map((x) => x.preview));

  return (
    <div id="music" className="space-y-4 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium">Autoplay soundtracks</p>
          <p className="text-xs text-muted-foreground">
            {autoplay ? "On: movie soundtracks and people's profile soundtracks start playing when you open them." : "Off: nothing plays until you press play."}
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

      <div className="space-y-3 border-t pt-4">
        <div>
          <p className="text-sm font-medium">Your profile soundtrack</p>
          <p className="text-xs text-muted-foreground">
            Songs from any movies, played in order (and on repeat) when people visit your profile. Up to {MAX_THEME_SONGS}.
            {!songs.length && (numberOne ? ` Until you add some, it plays the main song from your No. 1, ${numberOne.title}.` : " Add a No. 1 to your Top Four and it plays that until you pick songs.")}
          </p>
        </div>

        {songs.length > 0 && (
          <ol className="space-y-1">
            {songs.map((x, i) => (
              <li key={x.preview} className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-1.5 py-1 ring-1 ring-white/8">
                <span className="w-4 text-center text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                <SoundtrackPlayer src={x.preview} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{x.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{x.movie_title}{x.artist ? ` · ${x.artist}` : ""}</p>
                </div>
                <button type="button" disabled={pending || i === 0} onClick={() => move(i, -1)} aria-label="Move up" className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30">
                  <ChevronUp className="size-4" />
                </button>
                <button type="button" disabled={pending || i === songs.length - 1} onClick={() => move(i, 1)} aria-label="Move down" className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30">
                  <ChevronDown className="size-4" />
                </button>
                <button type="button" disabled={pending} onClick={() => save(songs.filter((y) => y.preview !== x.preview))} aria-label={`Remove ${x.name}`} className="rounded p-1 text-muted-foreground hover:text-destructive">
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ol>
        )}

        <div className="space-y-2">
          <p className="text-xs font-medium">Add songs</p>
          <div className="relative">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any movie" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            {q.trim().length >= 2 && hits.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-md border bg-popover p-1 shadow-xl">
                {hits.map((h) => (
                  <li key={h.id}>
                    <button
                      onClick={() => {
                        setBrowsing({ id: h.id, title: h.title });
                        setQ("");
                        setHits([]);
                      }}
                      className="flex w-full items-center gap-2 rounded p-1.5 text-left text-sm hover:bg-accent"
                    >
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
          {!browsing && numberOne && (
            <button type="button" onClick={() => setBrowsing(numberOne)} className="text-xs text-primary hover:underline">
              Or browse songs from your No. 1, {numberOne.title}
            </button>
          )}
          {browsing && (
            <div className="space-y-1 rounded-lg border p-2">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-medium">Songs from {browsing.title}</p>
                <button type="button" onClick={() => setBrowsing(null)} className="text-[11px] text-muted-foreground hover:text-foreground">Done</button>
              </div>
              <SongList
                key={browsing.id}
                movieId={browsing.id}
                added={added}
                onToggle={(s, on) => {
                  if (on && songs.length >= MAX_THEME_SONGS) return setMsg(`Your profile soundtrack holds ${MAX_THEME_SONGS} songs. Remove one first.`);
                  const next = on
                    ? [...songs, { name: s.name, artist: s.artist, preview: s.preview, movie_id: browsing.id, movie_title: browsing.title, artwork: null }]
                    : songs.filter((y) => y.preview !== s.preview);
                  save(next, on ? `Added "${s.name}".` : `Removed "${s.name}".`);
                }}
              />
            </div>
          )}
        </div>
        {pending && <p className="text-xs text-muted-foreground">Saving…</p>}
        {msg && !pending && <p className="text-xs text-muted-foreground">{msg}</p>}
      </div>
    </div>
  );
}
