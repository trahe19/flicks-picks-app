"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MiniPoster } from "@/components/gameplay/MiniPoster";
import { addToListAction, createListAction, deleteListAction, moveInListAction, removeFromListAction, updateListAction } from "@/app/actions/lists";

type Hit = { id: string; title: string; poster_url: string | null; release_date: string | null; href: string };

function target(h: Hit): { movieId?: string; tmdbId?: number } {
  const m = /^\/movies\/([0-9a-f-]{36})/.exec(h.href);
  if (m) return { movieId: m[1] };
  const t = /^\/film\/(\d+)/.exec(h.href);
  return t ? { tmdbId: Number(t[1]) } : {};
}

/** Add movies to your list (search any movie). */
export function ListAdder({ listId }: { listId: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) return;
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`).then((x) => x.json());
        setHits((r.movies ?? []).slice(0, 6));
      } catch {
        setHits([]);
      }
    }, 250);
  }, [q]);
  const add = (h: Hit) =>
    start(async () => {
      setError(null);
      const r = await addToListAction(listId, target(h));
      if (r.error) return setError(r.error);
      setQ("");
      setHits([]);
      router.refresh();
    });
  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-lg border px-2">
        <Search className="size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a movie…" className="h-9 flex-1 bg-transparent text-sm outline-none" />
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      {q.trim().length >= 2 && hits.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full rounded-lg border bg-popover p-1 shadow-xl">
          {hits.map((h) => (
            <li key={h.href}>
              <button disabled={pending} onClick={() => add(h)} className="flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm hover:bg-accent">
                <MiniPoster src={h.poster_url} title={h.title} className="h-9 w-6" />
                <span className="flex-1 truncate">{h.title}</span>
                <span className="text-xs text-muted-foreground">{h.release_date?.slice(0, 4)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Up / down / remove controls on one row. */
export function ListRowControls({ listId, movieId, first, last }: { listId: string; movieId: string; first: boolean; last: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (fn: () => Promise<unknown>) => start(async () => { await fn(); router.refresh(); });
  return (
    <span className="flex shrink-0 gap-0.5">
      <Button size="icon" variant="ghost" className="size-7" disabled={pending || first} onClick={() => go(() => moveInListAction(listId, movieId, -1))} aria-label="Move up">
        <ArrowUp className="size-3.5" />
      </Button>
      <Button size="icon" variant="ghost" className="size-7" disabled={pending || last} onClick={() => go(() => moveInListAction(listId, movieId, 1))} aria-label="Move down">
        <ArrowDown className="size-3.5" />
      </Button>
      <Button size="icon" variant="ghost" className="size-7" disabled={pending} onClick={() => go(() => removeFromListAction(listId, movieId))} aria-label="Remove">
        <Trash2 className="size-3.5" />
      </Button>
    </span>
  );
}

/** Title, description, public/private and delete. */
export function ListSettings({ list }: { list: { id: string; title: string; description: string | null; is_public: boolean } }) {
  const router = useRouter();
  const [title, setTitle] = useState(list.title);
  const [desc, setDesc] = useState(list.description ?? "");
  const [pub, setPub] = useState(list.is_public);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Edit list</summary>
      <div className="mt-3 space-y-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} rows={2} placeholder="What's this list about?" className="w-full rounded-md border bg-transparent px-3 py-2" />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} /> Public (anyone can see it)
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await updateListAction(list.id, { title, description: desc, is_public: pub });
                setMsg(r.error ?? "Saved.");
                router.refresh();
              })
            }
          >
            Save
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() =>
              confirm("Delete this list?") &&
              start(async () => {
                await deleteListAction(list.id);
                router.push("/u/me?tab=lists");
              })
            }
          >
            Delete list
          </Button>
        </div>
        {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
      </div>
    </details>
  );
}

/** New-list form. */
export function NewListForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [pub, setPub] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="List title, e.g. Best heist movies" />
      <textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} rows={3} placeholder="Description (optional)" className="w-full rounded-md border bg-transparent px-3 py-2 text-sm" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} /> Public
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button
        disabled={pending || !title.trim()}
        onClick={() =>
          start(async () => {
            const r = await createListAction(title, desc, pub);
            if (r.error || !r.data) return setError(r.error ?? "Couldn't create the list.");
            router.push(`/lists/${r.data}`);
          })
        }
      >
        Create list
      </Button>
    </div>
  );
}
