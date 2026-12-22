"use client";

import { useRouter } from "next/navigation";

/** Year picker for the movie rankings on the Movies page. */
export function RankYearSelect({ years, year, rank }: { years: number[]; year: number; rank: string }) {
  const router = useRouter();
  return (
    <select
      aria-label="Year"
      value={year}
      onChange={(e) => router.push(`/top?rank=${rank}&year=${e.target.value}#rankings`, { scroll: false })}
      className="rounded-full border bg-background px-3 py-1.5 text-sm"
    >
      {years.map((y) => (
        <option key={y} value={y}>{y}</option>
      ))}
    </select>
  );
}
