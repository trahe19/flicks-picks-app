import Link from "next/link";
import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";

/** The gold Premium badge shown next to a name. */
export function PremiumBadge({ className, link = true }: { className?: string; link?: boolean }) {
  const badge = (
    <span
      title="FlicksPicks Premium"
      className={cn("inline-flex items-center gap-0.5 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-400", className)}
    >
      <Crown className="size-3" /> Premium
    </span>
  );
  return link ? <Link href="/premium">{badge}</Link> : badge;
}
