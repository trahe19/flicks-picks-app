import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shown on the founders' profiles. */
export function CofounderBadge({ className }: { className?: string }) {
  return (
    <span
      title="FlicksPicks co-founder"
      className={cn("inline-flex items-center gap-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary", className)}
    >
      <Sparkles className="size-3" /> Co-founder
    </span>
  );
}
