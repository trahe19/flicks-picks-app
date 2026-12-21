import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shown on the founders' profiles. */
export function CofounderBadge({ className }: { className?: string }) {
  return (
    <span
      title="FlicksPicks co-founder"
      className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full leading-none bg-primary/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-primary", className)}
    >
      <Sparkles className="size-3 shrink-0" /> Co-founder
    </span>
  );
}
