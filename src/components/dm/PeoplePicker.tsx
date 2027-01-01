"use client";

import { useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { recipientsAction } from "@/app/actions/dm";
import type { DmPerson } from "@/services/dm.service";

/** Search people; with no search, the people you talk to and follow. */
export function PeoplePicker({ selected, onToggle, multi = true }: { selected: string[]; onToggle: (p: DmPerson) => void; multi?: boolean }) {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<DmPerson[] | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const r = await recipientsAction(q);
      if (live) setPeople(r.people);
    }, q ? 250 : 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-background px-3">
        <Search className="size-4 text-muted-foreground" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" className="h-10 flex-1 bg-transparent text-sm outline-none" />
      </label>
      <ul className="max-h-72 overflow-y-auto">
        {people?.map((p) => {
          const on = selected.includes(p.id);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => onToggle(p)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-white/5">
                {p.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.avatar_url} alt="" className="size-9 rounded-full object-cover" />
                ) : (
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">{p.name.slice(0, 1).toUpperCase()}</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  {p.username && <span className="block truncate text-xs text-muted-foreground">@{p.username}</span>}
                </span>
                {multi && (
                  <span className={cn("flex size-5 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-white/25")}>
                    {on && <Check className="size-3.5" />}
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {people && !people.length && (
          <li className="px-2 py-6 text-center text-sm text-muted-foreground">{q ? "No one by that name." : "Follow people to see them here, or search by name."}</li>
        )}
        {!people && <li className="px-2 py-6 text-center text-sm text-muted-foreground">Loading…</li>}
      </ul>
    </div>
  );
}
