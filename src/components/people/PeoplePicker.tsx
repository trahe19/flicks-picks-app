"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { searchPeople } from "@/utils/people-search";

export interface PickablePerson {
  id: string;
  name: string;
  username?: string | null;
  avatar: string | null;
  /** Shown greyed out with this reason (e.g. "Needs Premium"). */
  disabledReason?: string | null;
  /** Listed first, under its own heading (e.g. people you've played recently). */
  recent?: boolean;
}

function Face({ p }: { p: PickablePerson }) {
  return p.avatar ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.avatar} alt="" className="size-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-bold">{p.name.slice(0, 1).toUpperCase()}</span>
  );
}

/**
 * Pick people from a list that can get long: search by name or @username, recent people first,
 * picked people as chips at the top. Used by live challenges; reusable for any invite list.
 */
export function PeoplePicker({
  people,
  chosen,
  onToggle,
  max,
  disabled,
  placeholder = "Search by name or @username",
  emptyHint,
  recentLabel = "Recent",
  restLabel = "Everyone",
}: {
  people: PickablePerson[];
  chosen: string[];
  onToggle: (id: string) => void;
  max: number;
  disabled?: boolean;
  placeholder?: string;
  /** What to say when a search finds no one. */
  emptyHint?: (query: string) => React.ReactNode;
  recentLabel?: string;
  restLabel?: string;
}) {
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const found = useMemo(() => searchPeople(people, q), [people, q]);
  const searching = !!q.trim();
  const recent = searching ? [] : found.filter((p) => p.recent);
  const rest = searching ? found : found.filter((p) => !p.recent);
  const full = chosen.length >= max;

  const row = (p: PickablePerson) => {
    const on = chosen.includes(p.id);
    const off = disabled || !!p.disabledReason || (!on && full);
    return (
      <li key={p.id}>
        <button
          type="button"
          disabled={off}
          onClick={() => {
            onToggle(p.id);
            if (searching) {
              setQ("");
              input.current?.focus();
            }
          }}
          aria-pressed={on}
          className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-white/5 disabled:opacity-40", on && "bg-primary/10")}
        >
          <Face p={p} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{p.name}</span>
            {(p.username || p.disabledReason) && (
              <span className="block truncate text-xs text-muted-foreground">{p.disabledReason ?? `@${p.username}`}</span>
            )}
          </span>
          {!p.disabledReason && (
            <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-white/25")}>
              {on && <Check className="size-3.5" />}
            </span>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-2">
      {chosen.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chosen.map((id) => {
            const p = byId.get(id);
            if (!p) return null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onToggle(id)}
                className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
                aria-label={`Remove ${p.name}`}
              >
                {p.name} <X className="size-3.5" />
              </button>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-2 rounded-lg border px-3 focus-within:border-primary/60">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          className="h-10 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
        {searching && (
          <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="text-muted-foreground hover:text-foreground">
            <X className="size-4" />
          </button>
        )}
      </div>
      <div className="max-h-72 overflow-y-auto">
        {recent.length > 0 && (
          <>
            <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">{recentLabel}</p>
            <ul className="space-y-0.5">{recent.map(row)}</ul>
          </>
        )}
        {rest.length > 0 && (
          <>
            {!searching && recent.length > 0 && <p className="px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">{restLabel}</p>}
            <ul className="space-y-0.5">{rest.map(row)}</ul>
          </>
        )}
        {searching && !found.length && <p className="px-2 py-4 text-sm text-muted-foreground">{emptyHint ? emptyHint(q.trim()) : `No one matches “${q.trim()}”.`}</p>}
      </div>
    </div>
  );
}
