"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

const field = "h-9 rounded-md border bg-background px-2 text-sm";

/** Name search, Actors/Directors and ranking for the talent browser (updates the URL). */
export function TalentFilters({ sorts }: { sorts: Array<{ key: string; label: string }> }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const role = params.get("role") === "director" ? "director" : "actor";
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    router.push(`${pathname}${next.size ? `?${next}` : ""}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="tablist" aria-label="Actors or directors" className="flex h-9 rounded-md border p-0.5 text-sm font-medium">
        {(["actor", "director"] as const).map((r) => (
          <button
            key={r}
            role="tab"
            aria-selected={role === r}
            onClick={() => set({ role: r === "actor" ? "" : r })}
            className={cn("rounded px-3.5 transition", role === r ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
          >
            {r === "actor" ? "Actors" : "Directors"}
          </button>
        ))}
      </div>
      <form
        className="flex min-w-48 flex-1 items-center gap-2 rounded-md border px-2"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: q.trim() });
        }}
      >
        <Search className="size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="h-9 flex-1 bg-transparent text-sm outline-none" aria-label="Search by name" />
        {q && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQ("");
              if (params.get("q")) set({ q: "" });
            }}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </form>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        Ranked by
        <select aria-label="Ranked by" className={field} value={params.get("sort") ?? "season"} onChange={(e) => set({ sort: e.target.value === "season" ? "" : e.target.value })}>
          {sorts.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
