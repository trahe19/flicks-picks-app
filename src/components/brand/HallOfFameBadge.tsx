import Link from "next/link";
import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HofEntry } from "@/utils/hall-of-fame";

/** Gold "Hall of Fame #N" pill. Links to the All-Time Greats list it comes from. */
export function HallOfFameBadge({ entry, className }: { entry: HofEntry; className?: string }) {
  const params = new URLSearchParams();
  if (entry.view !== "movies") params.set("view", entry.view);
  if (entry.era) params.set("era", entry.era);
  const href = `/arcade/greats${params.size ? `?${params}` : ""}`;
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-linear-to-r from-amber-300 to-yellow-500 px-3 py-1 text-xs font-bold text-black shadow-[0_0_24px_rgba(251,191,36,0.35)] hover:brightness-105",
        className,
      )}
    >
      <Crown className="size-3.5" /> {entry.label} Hall of Fame #{entry.rank}
    </Link>
  );
}

/** Gold frame classes for a Hall of Fame poster or photo. */
export const HOF_FRAME = "ring-2 ring-amber-300/90 shadow-[0_0_40px_rgba(251,191,36,0.35)]";
