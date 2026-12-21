import Link from "next/link";
import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";

/** The gold Premium badge shown next to a name. */
export function PremiumBadge({ className, link = true }: { className?: string; link?: boolean }) {
  const badge = (
    <span
      title="FlicksPicks Premium"
      className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full leading-none bg-amber-400/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-400", className)}
    >
      <Crown className="size-3 shrink-0" /> Premium
    </span>
  );
  return link ? <Link href="/premium">{badge}</Link> : badge;
}
