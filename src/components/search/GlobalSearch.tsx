"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Film, User, Clapperboard, HelpCircle, Loader2, Building2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { SearchResults } from "@/services/search.service";

const EMPTY: SearchResults = { movies: [], people: [], studios: [], help: [] };
const TRY = ["Dune", "upcoming movies by A24", "movies with Zendaya", "Christopher Nolan", "how does scoring work"];

const shortDate = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;
const isFuture = (iso: string | null) => !!iso && iso > new Date().toISOString().slice(0, 10);

/** Header search: movies, actors & directors, and rules help in one box. ⌘K / Ctrl+K opens it. */
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchResults>(EMPTY);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onChange(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      abort.current?.abort();
      setRes(EMPTY);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(value.trim())}`, { signal: ctrl.signal });
        setRes((await r.json()) as SearchResults);
        setLoading(false);
      } catch (err) {
        if ((err as Error).name !== "AbortError") setLoading(false);
      }
    }, 220);
  }

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  const nothing = q.trim().length >= 2 && !loading && !res.movies.length && !res.people.length && !res.studios.length && !res.help.length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-md border border-border/70 bg-background/40 px-2.5 py-1.5 text-sm text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
        aria-label="Search movies, people and rules"
      >
        <Search className="size-4" />
        <span className="hidden lg:inline">Search</span>
        <kbd className="hidden rounded border px-1 text-[10px] lg:inline">⌘K</kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[12%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">Search FlicksPicks</DialogTitle>
          <div className="flex items-center gap-2 border-b px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Movies, actors, directors, studios, or a rules question…"
              className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            {loading && <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />}
          </div>

          <div className="max-h-[65vh] overflow-y-auto p-2">
            {q.trim().length < 2 && (
              <div className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">Try</p>
                <div className="flex flex-wrap gap-2">
                  {TRY.map((t) => (
                    <button key={t} onClick={() => onChange(t)} className="rounded-full border px-3 py-1 text-xs hover:border-primary/60">
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {res.didYouMean && (
              <p className="px-3 pb-1 pt-2 text-sm text-muted-foreground">
                Showing results for <span className="font-semibold text-foreground">{res.didYouMean}</span>
              </p>
            )}

            {res.help.length > 0 && (
              <Group icon={<HelpCircle className="size-3.5" />} label="Rules & help">
                {res.help.map((h) => (
                  <button key={h.id} onClick={() => go(h.href)} className="block w-full rounded-md px-3 py-2 text-left hover:bg-muted/60">
                    <p className="text-sm font-medium">{h.question}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{h.answer}</p>
                  </button>
                ))}
              </Group>
            )}

            {res.movies.length > 0 && (
              <Group icon={<Film className="size-3.5" />} label="Movies">
                <div className="grid grid-cols-3 gap-2 px-1 sm:grid-cols-6">
                  {res.movies.map((m) => (
                    <button key={m.id} onClick={() => go(m.href)} className="group text-left">
                      <div className="aspect-[2/3] overflow-hidden rounded-md bg-muted">
                        {m.poster_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.poster_url} alt="" className="size-full object-cover transition group-hover:scale-105" />
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-tight">{m.title}</p>
                      {m.release_date && (
                        <p className="text-[10px] text-muted-foreground">{isFuture(m.release_date) ? shortDate(m.release_date) : m.release_date.slice(0, 4)}</p>
                      )}
                      {m.outsidePool && <p className="text-[10px] text-primary">Not in a pool yet</p>}
                    </button>
                  ))}
                </div>
              </Group>
            )}

            {res.people.length > 0 && (
              <Group icon={<User className="size-3.5" />} label="Actors & directors">
                {res.people.map((p) => (
                  <div key={p.id} className="flex items-start gap-3 rounded-md px-3 py-2">
                    <div className="size-10 shrink-0 overflow-hidden rounded-full bg-muted">
                      {p.profile_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.profile_url} alt="" className="size-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link href={p.href} onClick={() => setOpen(false)} className="text-sm font-medium hover:underline">{p.name}</Link>
                      <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1">
                        {p.credits.length === 0 && (
                          <Link href={p.href} onClick={() => setOpen(false)} className="text-xs text-muted-foreground hover:underline">See their movies</Link>
                        )}
                        {p.credits.map((c) => (
                          <Link key={c.href + c.role} href={c.href} onClick={() => setOpen(false)} className="flex items-center gap-1 text-xs text-primary hover:underline">
                            {c.role === "director" ? <Clapperboard className="size-3" /> : <Film className="size-3" />}
                            {c.title}
                            {isFuture(c.date) && <span className="text-muted-foreground">({shortDate(c.date)})</span>}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </Group>
            )}

            {res.studios.map((st) => (
              <Group key={st.name} icon={<Building2 className="size-3.5" />} label={`Coming from ${st.name}`}>
                <div className="grid grid-cols-3 gap-2 px-1 sm:grid-cols-6">
                  {st.upcoming.map((m) => (
                    <button key={m.id} onClick={() => go(m.href)} className="group text-left">
                      <div className="aspect-[2/3] overflow-hidden rounded-md bg-muted">
                        {m.poster_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.poster_url} alt="" className="size-full object-cover transition group-hover:scale-105" />
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-tight">{m.title}</p>
                      <p className="text-[10px] text-muted-foreground">{shortDate(m.release_date)}</p>
                    </button>
                  ))}
                </div>
              </Group>
            ))}

            {nothing && (
              <p className="p-6 text-center text-sm text-muted-foreground">
                No luck with that one. Try fewer words or part of the title, like &ldquo;spider&rdquo;, or ask the Help button in the corner.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Group({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <section className="mb-2">
      <p className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </p>
      {children}
    </section>
  );
}
