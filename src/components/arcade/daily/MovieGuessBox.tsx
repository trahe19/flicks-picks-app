"use client";

import { useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { GUESSABLE } from "@/utils/daily-games";
import { cn } from "@/lib/utils";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/^the /, "");

/** Type a few letters, pick a movie from the all-time pool. */
export function MovieGuessBox({
  onPick,
  disabled,
  exclude = [],
  placeholder = "Search for a movie",
  options,
}: {
  onPick: (id: string) => void;
  disabled?: boolean;
  exclude?: string[];
  placeholder?: string;
  /** Movies to choose from (id, label); the curated all-time list when left out. */
  options?: Array<[string, string]>;
}) {
  const list = useMemo(() => (options ? options.map(([id, label]) => ({ id, label, key: norm(label) })) : GUESSABLE.map((m) => ({ ...m, key: norm(m.label) }))), [options]);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => {
    const n = norm(q.trim());
    if (n.length < 2) return [];
    const skip = new Set(exclude);
    const starts: typeof list = [];
    const has: typeof list = [];
    for (const m of list) {
      if (skip.has(m.id)) continue;
      if (m.key.startsWith(n)) starts.push(m);
      else if (m.key.includes(n)) has.push(m);
    }
    return [...starts, ...has].slice(0, 7);
  }, [q, exclude, list]);

  const pick = (id: string) => {
    onPick(id);
    setQ("");
    setHi(0);
    input.current?.focus();
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl border bg-card px-3 focus-within:border-primary">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          ref={input}
          value={q}
          disabled={disabled}
          onChange={(e) => {
            setQ(e.target.value);
            setHi(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setHi((h) => Math.min(h + 1, hits.length - 1));
            else if (e.key === "ArrowUp") setHi((h) => Math.max(h - 1, 0));
            else if (e.key === "Enter" && hits[hi]) {
              e.preventDefault();
              pick(hits[hi].id);
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground disabled:opacity-50"
        />
      </div>
      {hits.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border bg-popover shadow-xl" role="listbox">
          {hits.map((m, i) => (
            <li key={m.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(m.id)}
                className={cn("block w-full px-4 py-2.5 text-left text-sm", i === hi ? "bg-muted" : "hover:bg-muted/60")}
              >
                {m.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Share" for a finished daily: the phone's share sheet, else copy. */
export async function shareResult(text: string): Promise<"shared" | "copied" | "failed"> {
  const url = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
  try {
    if (navigator.share) {
      await navigator.share({ text: `${text}\n${url}` });
      return "shared";
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}
