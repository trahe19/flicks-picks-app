"use client";

import { useRouter } from "next/navigation";

/** Pick a year from a scrolling list and jump to its movies. */
export function YearJump({ years }: { years: number[] }) {
  const router = useRouter();
  return (
    <select
      aria-label="Browse movies by year"
      defaultValue=""
      onChange={(e) => e.target.value && router.push(`/movies?year=${e.target.value}`)}
      className="h-10 w-full max-w-xs rounded-md border bg-background px-3 text-sm font-medium"
    >
      <option value="" disabled>
        Choose a year…
      </option>
      {years.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  );
}
