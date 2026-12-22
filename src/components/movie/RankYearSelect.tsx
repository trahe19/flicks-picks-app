"use client";

import { useRouter } from "next/navigation";

/** Year picker for the movie rankings on the Movies page. */
export function RankYearSelect({ years, year }: { years: number[]; year: number }) {
  const router = useRouter();
  return (
    <select
      aria-label="Year"
      value={year}
      onChange={(e) => router.push(`/top?rank=movie&year=${e.target.value}#rankings`, { scroll: false })}
      className="rounded-full border bg-background px-3 py-1.5 text-sm"
    >
      {years.map((y) => (
        <option key={y} value={y}>{y}</option>
      ))}
    </select>
  );
}
