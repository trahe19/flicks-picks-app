"use client";

import { useRouter } from "next/navigation";

/** Season picker for mock drafts. Locked seasons (Premium) send you to /premium. */
export function MockYearSelect({ years, year }: { years: Array<{ year: number; locked: boolean }>; year: number }) {
  const router = useRouter();
  return (
    <select
      aria-label="Season"
      value={year}
      onChange={(e) => {
        const y = years.find((x) => x.year === Number(e.target.value));
        router.push(y?.locked ? "/premium" : `/mock-draft?year=${e.target.value}`);
      }}
      className="rounded-full border bg-background px-3 py-1.5 text-sm"
    >
      {years.map((y) => (
        <option key={y.year} value={y.year}>
          {y.year} season{y.locked ? " 🔒 Premium" : ""}
        </option>
      ))}
    </select>
  );
}
