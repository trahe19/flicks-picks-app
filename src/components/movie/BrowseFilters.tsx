"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

const field = "h-9 rounded-md border bg-background px-2 text-sm";

/** Year, genre, sort and title search for the Movies browser (updates the URL). */
export function BrowseFilters({ years, genres, sorts }: { years: number[]; genres: string[]; sorts: Array<{ key: string; label: string }> }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.push(`${pathname}${next.size ? `?${next}` : ""}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form
        className="flex min-w-48 flex-1 items-center gap-2 rounded-md border px-2"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", q.trim());
        }}
      >
        <Search className="size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles" className="h-9 flex-1 bg-transparent text-sm outline-none" aria-label="Search titles" />
      </form>
      <select aria-label="Year" className={field} value={params.get("year") ?? ""} onChange={(e) => set("year", e.target.value)}>
        <option value="">All years</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <select aria-label="Genre" className={field} value={params.get("genre") ?? ""} onChange={(e) => set("genre", e.target.value)}>
        <option value="">All genres</option>
        {genres.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
      <select aria-label="Sort" className={field} value={params.get("sort") ?? "popular"} onChange={(e) => set("sort", e.target.value === "popular" ? "" : e.target.value)}>
        {sorts.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <input type="checkbox" checked={params.get("released") === "1"} onChange={(e) => set("released", e.target.checked ? "1" : "")} /> Out now
      </label>
    </div>
  );
}
