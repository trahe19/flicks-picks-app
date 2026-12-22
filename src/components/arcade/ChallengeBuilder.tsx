"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { Check, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SALARY_CAP, SLOTS, validateLineup, type ChallengeKind, type PickInput, type SlotKey } from "@/utils/challenge";
import Link from "next/link";
import { saveChallengeAction, practiceAction } from "@/app/actions/challenge";
import type { PracticeResult } from "@/services/arcade-stats.service";
import { ShareToLobby } from "@/components/arcade/ShareToLobby";
import type { PoolItem } from "@/services/challenge.service";

const money = (n: number) => `$${n.toLocaleString()}`;
const KIND_LABEL: Record<ChallengeKind | "all", string> = { all: "All", movie: "Movies", actor: "Actors", director: "Directors" };

function Thumb({ item, className }: { item: PoolItem; className?: string }) {
  return item.image ? (
    <Image src={item.image} alt="" width={48} height={72} unoptimized className={cn("object-cover", item.kind === "movie" ? "rounded" : "rounded-full", className)} />
  ) : (
    <span className={cn("flex items-center justify-center bg-muted text-[10px] text-muted-foreground", item.kind === "movie" ? "rounded" : "rounded-full", className)}>
      {item.name.slice(0, 2)}
    </span>
  );
}

/** Pick 3 movies, 2 actors and a director under the cap. Unsaved picks stay on this device if you leave. */
export function ChallengeBuilder({ month, pool, initial, lockLabel, practice = false }: { month: string; pool: PoolItem[]; initial: PickInput[] | null; lockLabel: string; practice?: boolean }) {
  const byKey = useMemo(() => new Map(pool.map((p) => [p.key, p])), [pool]);
  const [slots, setSlots] = useState<Partial<Record<SlotKey, string>>>(() =>
    Object.fromEntries((initial ?? []).filter((p) => byKey.has(p.key)).map((p) => [p.slot, p.key]))
  );
  const [savedSig, setSavedSig] = useState(JSON.stringify(initial ?? []));
  const [tab, setTab] = useState<ChallengeKind | "all">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"salary" | "date">("salary");
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<PracticeResult | null>(null);

  const picked = new Set(Object.values(slots));
  const used = Object.values(slots).reduce((n, k) => n + (k ? byKey.get(k)?.salary ?? 0 : 0), 0);
  const left = SALARY_CAP - used;
  const open = SLOTS.filter((s) => !slots[s.key]).length;
  const picks: PickInput[] = SLOTS.filter((s) => slots[s.key]).map((s) => ({ slot: s.key, key: slots[s.key]! }));
  const dirty = JSON.stringify(picks) !== savedSig;

  // Keep unsaved picks on this device, so leaving the page doesn't lose them.
  const draftKey = `${practice ? "practice" : "challenge"}-draft-${month}`;
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = (JSON.parse(raw) as PickInput[]).filter((p) => byKey.has(p.key));
      if (JSON.stringify(draft) === savedSig) return;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from this device's storage
      setSlots(Object.fromEntries(draft.map((p) => [p.slot, p.key])));
      setMsg({ text: "Picked up where you left off. Save to lock in these changes." });
    } catch {
      /* storage blocked */
    }
  }, [draftKey, byKey, savedSig]);
  useEffect(() => {
    if (!restored.current) return;
    try {
      if (dirty) localStorage.setItem(draftKey, JSON.stringify(picks));
      else localStorage.removeItem(draftKey);
    } catch {
      /* storage blocked */
    }
  }, [draftKey, dirty, picks]);

  const add = (item: PoolItem) => {
    const slot = SLOTS.find((s) => !slots[s.key] && s.accepts.includes(item.kind));
    if (!slot) return setMsg({ text: `No open spot for ${item.kind === "movie" ? "a movie" : `an ${item.kind}`}. Remove one first.`, error: true });
    setMsg(null);
    setSlots((s) => ({ ...s, [slot.key]: item.key }));
  };
  const remove = (key: string) => setSlots((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== key)));

  const list = pool
    .filter((p) => tab === "all" || p.kind === tab)
    .filter((p) => !q.trim() || `${p.name} ${p.detail}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (sort === "salary" ? b.salary - a.salary : (a.release ?? "9").localeCompare(b.release ?? "9")));

  const save = () => {
    const err = validateLineup(picks, (k) => byKey.get(k)?.salary);
    if (err) return setMsg({ text: err, error: true });
    start(async () => {
      if (practice) {
        const p = await practiceAction(month, picks);
        if (p.error || !p.result) return setMsg({ text: p.error ?? "Couldn't score that lineup.", error: true });
        setResult(p.result);
        setSavedSig(JSON.stringify(picks));
        setMsg(null);
        return;
      }
      const r = await saveChallengeAction(month, picks);
      if (r.error) return setMsg({ text: r.error, error: true });
      setSavedSig(JSON.stringify(picks));
      setMsg({ text: `Lineup saved. You can change it until ${lockLabel}.` });
    });
  };

  return (
    <div className="space-y-6">
      {/* Lineup */}
      <section className="space-y-3 rounded-2xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Your lineup</h2>
          <div className="text-right text-sm">
            <span className={cn("font-bold tabular-nums", left < 0 ? "text-destructive" : "text-primary")}>{money(left)}</span>{" "}
            <span className="text-muted-foreground">left of {money(SALARY_CAP)}</span>
            {open > 0 && left > 0 && <p className="text-xs text-muted-foreground">{money(Math.floor(left / open))} per open spot</p>}
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full transition-all", left < 0 ? "bg-destructive" : "bg-primary")} style={{ width: `${Math.min(100, (used / SALARY_CAP) * 100)}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {SLOTS.map((s) => {
            const item = slots[s.key] ? byKey.get(slots[s.key]!) : undefined;
            return (
              <div key={s.key} className={cn("relative flex min-h-36 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center", !item && "border-dashed")}>
                <span className="absolute left-2 top-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</span>
                {item ? (
                  <>
                    <Thumb item={item} className={item.kind === "movie" ? "h-18 w-12" : "size-14"} />
                    <p className="line-clamp-2 text-xs font-medium leading-tight">{item.name}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">{money(item.salary)}</p>
                    <button onClick={() => remove(item.key)} className="absolute right-1.5 top-1.5 text-muted-foreground hover:text-destructive" aria-label={`Remove ${item.name}`}>
                      <X className="size-3.5" />
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">{`Add ${s.label.toLowerCase()}`}</span>
                )}
              </div>
            );
          })}
        </div>
        {practice && result ? (
          <div className="space-y-3 rounded-xl bg-primary/10 p-4 ring-1 ring-primary/30">
            <div className="flex flex-wrap items-end gap-6">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Accuracy</p>
                <p className="text-4xl font-black tabular-nums text-primary">{result.accuracy}%</p>
              </div>
              <div className="text-sm">
                <p>Your lineup: <span className="font-bold tabular-nums">{result.points.toFixed(1)} pts</span></p>
                <p className="text-muted-foreground">Best possible: <span className="font-semibold tabular-nums text-foreground">{result.best.toFixed(1)} pts</span></p>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">The best lineup</p>
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {result.bestKeys.map((k) => (
                  <li key={k} className="flex justify-between gap-2">
                    <span className="truncate">{byKey.get(k)?.name ?? k}</span>
                    <span className="tabular-nums text-muted-foreground">{money(byKey.get(k)?.salary ?? 0)} · {(result.itemPoints[k] ?? 0).toFixed(1)} pts</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/arcade/monthly/practice" className="inline-block rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Deal another month</Link>
              <ShareToLobby game="monthly_practice" roundKey={month} detail={`${result.points.toFixed(1)} of ${result.best.toFixed(1)} possible points`} />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={save} disabled={pending || (!practice && !dirty) || picks.length < SLOTS.length}>
              {pending ? (practice ? "Scoring…" : "Saving…") : practice ? "Lock in & reveal" : initial ? "Save changes" : "Enter lineup"}
            </Button>
            <span className="text-xs text-muted-foreground">{practice ? "Unlimited practice. See how close you get to the best possible lineup." : `Change it as often as you like until ${lockLabel}.`}</span>
          </div>
        )}
        {msg && <p className={cn("text-sm", msg.error ? "text-destructive" : "text-emerald-400")}>{msg.text}</p>}
      </section>

      {/* Pool */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "movie", "actor", "director"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cn("rounded-full border px-3 py-1 text-sm", tab === k ? "border-primary bg-primary/15" : "text-muted-foreground hover:border-primary/50")}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
          <div className="relative ml-auto">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-44 rounded-full border bg-background py-1.5 pl-8 pr-3 text-sm" />
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value as "salary" | "date")} className="rounded-md border bg-background px-2 py-1.5 text-sm">
            <option value="salary">Highest salary</option>
            <option value="date">Release date</option>
          </select>
        </div>
        <ul className="divide-y rounded-2xl border">
          {list.map((p) => {
            const on = picked.has(p.key);
            const tooPricey = !on && p.salary > left;
            return (
              <li key={p.key} className={cn("flex items-center gap-3 px-3 py-2", on && "bg-primary/10")}>
                <Thumb item={p} className={p.kind === "movie" ? "h-12 w-8 shrink-0" : "size-9 shrink-0"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.kind === "movie" ? `Opens ${p.detail}` : `${p.kind === "actor" ? "Actor" : "Director"} · ${p.detail}`}
                  </p>
                </div>
                <span className={cn("w-20 text-right text-sm font-semibold tabular-nums", tooPricey && "text-muted-foreground")}>{money(p.salary)}</span>
                <button
                  onClick={() => (on ? remove(p.key) : add(p))}
                  className={cn("flex size-8 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60")}
                  aria-label={on ? `Remove ${p.name}` : `Add ${p.name}`}
                >
                  {on ? <Check className="size-4" /> : <Plus className="size-4" />}
                </button>
              </li>
            );
          })}
          {list.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">Nothing matches.</li>}
        </ul>
      </section>
    </div>
  );
}
