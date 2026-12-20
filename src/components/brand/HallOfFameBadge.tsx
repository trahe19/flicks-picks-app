import Link from "next/link";
import { Crown, Gem } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HofEntry } from "@/utils/hall-of-fame";

const STYLE = {
  platinum: "bg-linear-to-r from-slate-100 via-white to-slate-300 text-slate-900 shadow-[0_0_28px_rgba(226,232,240,0.45)]",
  gold: "bg-linear-to-r from-amber-300 to-yellow-500 text-black shadow-[0_0_24px_rgba(251,191,36,0.35)]",
};

/** "Platinum · #3 Directors" pill. Links to the FlicksPicks 100 list it comes from. */
export function HallOfFameBadge({ entry, className }: { entry: HofEntry; className?: string }) {
  const href = entry.view === "movies" ? "/arcade/greats" : `/arcade/greats?view=${entry.view}`;
  const Icon = entry.tier === "platinum" ? Gem : Crown;
  return (
    <Link href={href} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold hover:brightness-105", STYLE[entry.tier], className)}>
      <Icon className="size-3.5" />
      {entry.tier === "platinum" ? "Platinum" : "Gold"} · #{entry.rank} {entry.list}
    </Link>
  );
}

/** Frame classes for a tiered poster or photo. */
export const tierFrame = (tier: HofEntry["tier"] | null | undefined) =>
  tier === "platinum"
    ? "ring-2 ring-slate-100/90 shadow-[0_0_44px_rgba(226,232,240,0.4)]"
    : tier === "gold"
      ? "ring-2 ring-amber-300/90 shadow-[0_0_40px_rgba(251,191,36,0.35)]"
      : "";

/** Title gradient for tiered names. */
export const tierText = (tier: HofEntry["tier"] | null | undefined) =>
  tier === "platinum"
    ? "bg-linear-to-r from-slate-100 via-white to-slate-300 bg-clip-text text-transparent"
    : tier === "gold"
      ? "bg-linear-to-r from-amber-200 via-yellow-300 to-amber-400 bg-clip-text text-transparent"
      : "";
