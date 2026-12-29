"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Loader2, Plus, Search, X } from "lucide-react";
import { searchCatalogMoviesAction } from "@/app/actions/library";
import { shareListAction } from "@/app/actions/templates";
import { ListView } from "@/components/templates/ListView";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TEMPLATES, templateDef, type ListMovie, type ListPostData, type TemplateKind } from "@/utils/templates";
import { ownWords } from "@/utils/own-words";

const DRAFT_KEY = "fp-template-draft-v1";
type Hit = { id: string; title: string; year: string | null; poster: string | null };

/** Pick a template, search movies into its rows, post it to the Lobby. */
export function TemplateEditor({ signedIn, initial, initialTitle }: { signedIn: boolean; initial?: TemplateKind; initialTitle?: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<TemplateKind>(initial ?? "tier");
  const def = templateDef(kind)!;
  const [title, setTitle] = useState(initialTitle ?? "");
  const [rows, setRows] = useState<ListMovie[][]>(() => def.rows.map(() => []));
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<{ row: number; idx: number } | null>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [posting, start] = useTransition();

  // Keep a draft on this device.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as { kind: TemplateKind; title: string; rows: ListMovie[][] } | null;
        // A draft comes back unless you came here for a specific prompt (like the list of the week).
        if (d && !initialTitle && (!initial || d.kind === initial) && templateDef(d.kind)) {
          setKind(d.kind);
          setTitle(d.title);
          setRows(d.rows);
        }
      } catch {
        /* no draft */
      }
    }, 0);
    return () => clearTimeout(t);
  }, [initial, initialTitle]);
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ kind, title, rows }));
    } catch {
      /* storage blocked */
    }
  }, [kind, title, rows]);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => searchCatalogMoviesAction(q).then(setHits).catch(() => setHits([])), 220);
    return () => clearTimeout(t);
  }, [q]);

  const switchTo = (k: TemplateKind) => {
    const d = templateDef(k)!;
    // Carry the movies over into the new rows as far as they fit.
    const flat = rows.flat();
    const next: ListMovie[][] = d.rows.map(() => []);
    if (d.rows.length === 1) next[0] = flat.slice(0, d.perRow);
    else rows.forEach((r, i) => (next[Math.min(i, d.rows.length - 1)] = [...next[Math.min(i, d.rows.length - 1)], ...r].slice(0, d.perRow)));
    setKind(k);
    setRows(next);
    setActive(0);
    setPicked(null);
  };

  const inList = useMemo(() => new Set(rows.flat().map((m) => m.id)), [rows]);
  const add = (h: Hit) => {
    if (inList.has(h.id)) return setError(`${h.title} is already on your list.`);
    if (rows[active].length >= def.perRow) return setError(`${def.rows[active].label} is full (${def.perRow} max). Pick another row.`);
    setError(null);
    setRows((r) => r.map((row, i) => (i === active ? [...row, h] : row)));
    setQ("");
    setHits([]);
  };
  const remove = (row: number, idx: number) => {
    setRows((r) => r.map((x, i) => (i === row ? x.filter((_, j) => j !== idx) : x)));
    setPicked(null);
  };
  /** Move a movie to another row (tiers) or along its row (rankings). */
  const move = (row: number, idx: number, dRow: number, dIdx: number) => {
    const next = rows.map((x) => [...x]);
    const nr = Math.max(0, Math.min(next.length - 1, row + dRow));
    if (dRow && next[nr].length >= def.perRow) return setError(`${def.rows[nr].label} is full.`);
    const [m] = next[row].splice(idx, 1);
    const ni = dRow ? next[nr].length : Math.max(0, Math.min(next[nr].length, idx + dIdx));
    next[nr].splice(ni, 0, m);
    setRows(next);
    setPicked({ row: nr, idx: ni });
  };

  const data: ListPostData = { template: kind, title: title.trim() || def.name, rows: def.rows.map((r, i) => ({ label: r.label, movies: rows[i] ?? [] })) };
  const count = rows.flat().length;
  const post = () => {
    if (!count) return setError("Add at least one movie first.");
    start(async () => {
      const r = await shareListAction(data, caption);
      if (r.error) return setError(r.error);
      localStorage.removeItem(DRAFT_KEY);
      router.push(`/r/${r.id}`);
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <section className="min-w-0 space-y-5">
        {/* 1. Template */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TEMPLATES.map((t) => (
            <button
              key={t.kind}
              onClick={() => switchTo(t.kind)}
              className={cn(
                "rounded-xl border p-3 text-left transition",
                kind === t.kind ? "border-transparent ring-2" : "hover:border-white/30",
              )}
              style={kind === t.kind ? { boxShadow: `inset 0 0 0 999px ${t.rows[0].color}14`, ["--tw-ring-color" as string]: t.rows[0].color } : undefined}
            >
              <span className="flex gap-0.5">
                {t.rows.slice(0, 6).map((r) => (
                  <span key={r.label} className="h-1.5 flex-1 rounded-full" style={{ background: r.color }} />
                ))}
              </span>
              <span className="mt-2 block text-sm font-semibold">{t.name}</span>
              <span className="block text-[11px] leading-snug text-muted-foreground">{t.blurb}</span>
            </button>
          ))}
        </div>

        {/* 2. Title */}
        <div className="space-y-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 80))}
            placeholder={`Title, e.g. ${def.ideas[0]}`}
            className="h-11 w-full rounded-lg border bg-background px-3 text-base font-semibold"
            aria-label="Title"
          />
          <div className="flex flex-wrap gap-1.5">
            {def.ideas.map((i) => (
              <button key={i} onClick={() => setTitle(i)} className="rounded-full border px-2.5 py-0.5 text-[11px] text-muted-foreground hover:border-primary/60 hover:text-foreground">
                {i}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Search, then the rows */}
        <div className="space-y-2">
          <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 rounded-xl border bg-card/95 p-2 shadow-xl backdrop-blur">
            <p className="mb-1.5 px-1 text-[11px] text-muted-foreground">
              Adding to <span className="font-bold" style={{ color: def.rows[active].color }}>{def.rows[active].label}</span>. Tap a row to switch. Tap a poster to move or remove it.
            </p>
            <div className="flex items-center gap-2 rounded-lg border bg-background px-2">
              <Search className="size-4 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a movie to add" className="h-10 flex-1 bg-transparent text-sm outline-none" aria-label="Search a movie" />
              {q && (
                <button onClick={() => (setQ(""), setHits([]))} aria-label="Clear search" className="text-muted-foreground hover:text-foreground">
                  <X className="size-4" />
                </button>
              )}
            </div>
            {q.trim().length >= 2 && hits.length > 0 && (
              <ul className="mt-1.5 grid max-h-64 grid-cols-1 gap-0.5 overflow-y-auto">
                {hits.map((h) => (
                  <li key={h.id}>
                    <button onClick={() => add(h)} disabled={inList.has(h.id)} className="flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm hover:bg-accent disabled:opacity-40">
                      {h.poster ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={h.poster} alt="" className="h-12 w-8 rounded object-cover" />
                      ) : (
                        <span className="h-12 w-8 rounded bg-muted" />
                      )}
                      <span className="min-w-0 flex-1 truncate">
                        {h.title} <span className="text-muted-foreground">{h.year}</span>
                      </span>
                      <span className="text-xs font-semibold" style={{ color: def.rows[active].color }}>
                        {inList.has(h.id) ? "Added" : `+ ${def.rows[active].label}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {def.rows.map((r, i) => (
            <div
              key={r.label}
              onClick={() => setActive(i)}
              className={cn("flex cursor-pointer items-stretch gap-2 rounded-xl border p-1.5 transition", active === i ? "border-transparent" : "hover:border-white/25")}
              style={active === i ? { boxShadow: `0 0 0 2px ${r.color}` } : undefined}
            >
              <span className="flex w-16 shrink-0 flex-col items-center justify-center rounded-lg px-1 text-center font-black leading-tight text-neutral-950" style={{ background: r.color }}>
                <span className={def.rows.length > 2 ? "text-xl" : "text-[11px] uppercase"}>{r.label}</span>
                <span className="text-[9px] font-semibold opacity-70">
                  {rows[i]?.length ?? 0}/{def.perRow}
                </span>
              </span>
              <div className="flex flex-1 flex-wrap items-center gap-1.5">
                {(rows[i] ?? []).map((m, j) => {
                  const isPicked = picked?.row === i && picked.idx === j;
                  return (
                    <span key={m.id} className="relative">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setPicked(isPicked ? null : { row: i, idx: j });
                        }}
                        title={m.title}
                        className={cn("relative block w-12 overflow-hidden rounded-md ring-1 ring-black/40 transition", isPicked && "ring-2 ring-white")}
                      >
                        {m.poster ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.poster} alt={m.title} className="aspect-[2/3] w-full object-cover" />
                        ) : (
                          <span className="flex aspect-[2/3] items-center justify-center bg-white/5 p-0.5 text-[8px]">{m.title}</span>
                        )}
                        {def.ranked && <span className="absolute left-0.5 top-0 text-sm font-black text-white drop-shadow">{j + 1}</span>}
                      </button>
                      {isPicked && (
                        <span className="absolute -bottom-8 left-1/2 z-10 flex -translate-x-1/2 gap-0.5 rounded-full bg-black/90 p-0.5 shadow-lg ring-1 ring-white/20" onClick={(e) => e.stopPropagation()}>
                          {def.rows.length > 1 && (
                            <>
                              <IconBtn label="Move up a row" onClick={() => move(i, j, -1, 0)} disabled={i === 0}>
                                <ArrowUp className="size-3.5" />
                              </IconBtn>
                              <IconBtn label="Move down a row" onClick={() => move(i, j, 1, 0)} disabled={i === def.rows.length - 1}>
                                <ArrowDown className="size-3.5" />
                              </IconBtn>
                            </>
                          )}
                          <IconBtn label="Move left" onClick={() => move(i, j, 0, -1)} disabled={j === 0}>
                            <ArrowLeft className="size-3.5" />
                          </IconBtn>
                          <IconBtn label="Move right" onClick={() => move(i, j, 0, 1)} disabled={j === (rows[i]?.length ?? 1) - 1}>
                            <ArrowRight className="size-3.5" />
                          </IconBtn>
                          <IconBtn label="Remove" onClick={() => remove(i, j)}>
                            <X className="size-3.5 text-rose-400" />
                          </IconBtn>
                        </span>
                      )}
                    </span>
                  );
                })}
                {(rows[i]?.length ?? 0) < def.perRow && (
                  <span className={cn("flex aspect-[2/3] w-12 items-center justify-center rounded-md border border-dashed text-muted-foreground", active === i && "border-white/50 text-foreground")}>
                    <Plus className="size-4" />
                  </span>
                )}
              </div>
            </div>
          ))}

        </div>
      </section>

      {/* Preview + post */}
      <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">How it looks in the Lobby</p>
        <ListView data={data} link={false} />
        <textarea {...ownWords} value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 500))} placeholder="Say something about it (optional)" rows={2} className="w-full rounded-lg border bg-background p-2 text-sm" />
        {error && <p className="text-sm text-rose-400">{error}</p>}
        {signedIn ? (
          <Button onClick={post} disabled={posting || !count} className="w-full">
            {posting ? <Loader2 className="size-4 animate-spin" /> : null} Post to the Lobby
          </Button>
        ) : (
          <Link href="/login" className="block rounded-md bg-primary px-4 py-2 text-center text-sm font-semibold text-primary-foreground">
            Sign in to post
          </Link>
        )}
        <p className="text-center text-[11px] text-muted-foreground">It shows in the Lobby, your followers&apos; feeds and on your profile.</p>
      </aside>
    </div>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} disabled={disabled} className="flex size-7 items-center justify-center rounded-full text-white hover:bg-white/15 disabled:opacity-30">
      {children}
    </button>
  );
}
