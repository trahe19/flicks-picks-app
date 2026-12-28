import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shown on Certified Critics' profiles. */
export function CertifiedBadge({ className }: { className?: string }) {
  return (
    <span
      title="Certified Critic: 20+ written reviews and a full profile"
      className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-primary/40 bg-primary/10 px-2 py-1 text-[10px] font-bold uppercase leading-none tracking-wide text-primary", className)}
    >
      <BadgeCheck className="size-3 shrink-0" /> Certified Critic
    </span>
  );
}
