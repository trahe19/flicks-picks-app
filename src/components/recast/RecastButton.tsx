"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Popcorn, Search, Shuffle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createRecastAction, searchActorsAction } from "@/app/actions/recast";
import type { ActorHit } from "@/services/recast.service";
import { cn } from "@/lib/utils";
import { ownWords } from "@/utils/own-words";

type Cast = { name: string; character: string | null; photoUrl: string | null };

function Face({ src, name, className }: { src: string | null; name: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn("rounded-full object-cover", className)} />
  ) : (
    <span className={cn("flex items-center justify-center rounded-full bg-muted text-[10px] font-bold", className)}>
      {name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
    </span>
  );
}

/** Search box for one role: type a name, pick an actor. */
function ActorPicker({ onPick }: { onPick: (a: ActorHit) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ActorHit[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      searchActorsAction(q).then(setHits);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search for an actor"
        className="w-full rounded-md border bg-background py-1.5 pl-8 pr-2 text-sm"
      />
      {q.trim().length >= 2 && hits.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border bg-popover p-1 shadow-xl">
          {hits.map((h) => (
            <li key={h.tmdb_id}>
              <button type="button" onClick={() => onPick(h)} className="flex w-full items-center gap-2 rounded p-1.5 text-left text-sm hover:bg-accent">
                <Face src={h.photo} name={h.name} className="size-8 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{h.name}</span>
                  {h.known_for && <span className="block truncate text-xs text-muted-foreground">{h.known_for}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Recast it": swap any of the top-billed actors, add a caption and post it to the Lobby. */
export function RecastButton({ movieId, movieTitle, cast, signedIn }: { movieId: string; movieTitle: string; cast: Cast[]; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [picks, setPicks] = useState<Record<number, ActorHit>>({});
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [postedId, setPostedId] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const roles = cast.slice(0, 8);
  const count = Object.keys(picks).length;

  if (!roles.length) return null;
  const post = () =>
    start(async () => {
      setError(null);
      const swaps = Object.entries(picks).map(([i, a]) => ({
        character: roles[Number(i)].character,
        from: { name: roles[Number(i)].name, photo: roles[Number(i)].photoUrl },
        to: { name: a.name, photo: a.photo, tmdb_id: a.tmdb_id },
      }));
      const r = await createRecastAction(movieId, swaps, caption);
      if (r.id) setPostedId(r.id);
      else setError(r.error ?? "Couldn't post that.");
    });

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="gap-1.5">
        <Shuffle className="size-4" /> Recast it
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-card p-5 ring-1 ring-white/10 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Recast {movieTitle}</h2>
                <p className="text-sm text-muted-foreground">Swap anyone you want, then see what the Lobby thinks.</p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-1 hover:bg-accent">
                <X className="size-5" />
              </button>
            </div>

            {postedId ? (
              <div className="space-y-3 py-6 text-center">
                <Popcorn className="mx-auto size-10 text-primary" />
                <p className="text-lg font-semibold">Your recast is in the Lobby</p>
                <Link href={`/r/${postedId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                  See the reactions <ArrowRight className="size-4" />
                </Link>
              </div>
            ) : (
              <>
                <ul className="space-y-2">
                  {roles.map((c, i) => {
                    const p = picks[i];
                    return (
                      <li key={`${c.name}-${i}`} className={cn("rounded-xl border p-2.5", p && "border-primary/60 bg-primary/5")}>
                        <div className="flex items-center gap-2.5">
                          <Face src={c.photoUrl} name={c.name} className={cn("size-10 shrink-0", p && "opacity-40 grayscale")} />
                          <div className="min-w-0 flex-1">
                            <p className={cn("truncate text-sm font-medium", p && "text-muted-foreground line-through")}>{c.name}</p>
                            {c.character && <p className="truncate text-xs text-muted-foreground">as {c.character}</p>}
                          </div>
                          {p ? (
                            <>
                              <ArrowRight className="size-4 shrink-0 text-primary" />
                              <Face src={p.photo} name={p.name} className="size-10 shrink-0 ring-2 ring-primary" />
                              <span className="w-24 truncate text-sm font-semibold">{p.name}</span>
                              <button
                                onClick={() => setPicks((x) => Object.fromEntries(Object.entries(x).filter(([k]) => Number(k) !== i)))}
                                aria-label="Undo"
                                className="rounded-full p-1 text-muted-foreground hover:bg-accent"
                              >
                                <X className="size-4" />
                              </button>
                            </>
                          ) : (
                            <button onClick={() => setEditing(editing === i ? null : i)} className="shrink-0 rounded-full border px-3 py-1 text-xs font-semibold hover:border-primary/60">
                              {editing === i ? "Cancel" : "Swap"}
                            </button>
                          )}
                        </div>
                        {editing === i && !p && (
                          <div className="mt-2">
                            <ActorPicker
                              onPick={(a) => {
                                setPicks((x) => ({ ...x, [i]: a }));
                                setEditing(null);
                              }}
                            />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <textarea {...ownWords}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.slice(0, 500))}
                  placeholder="Add a caption (why this cast works)"
                  rows={2}
                  className="mt-4 w-full rounded-md border bg-background p-2 text-sm"
                />
                {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
                {signedIn ? (
                  <Button onClick={post} disabled={!count || pending} className="mt-3 w-full">
                    {pending ? "Posting…" : count ? `Post ${count} swap${count === 1 ? "" : "s"} to the Lobby` : "Swap at least one actor"}
                  </Button>
                ) : (
                  <Button asChild className="mt-3 w-full">
                    <Link href="/login">Sign in to post your recast</Link>
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
