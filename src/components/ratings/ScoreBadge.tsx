import { cn } from "@/lib/utils";
import { formatScore, scoreTone } from "@/utils/rating";

/** The site-wide FlicksPicks score: average of everyone's ratings, with how many. */
export function ScoreBadge({
  avg,
  count,
  size = "sm",
  className,
}: {
  avg: number | null | undefined;
  count?: number;
  size?: "sm" | "lg";
  className?: string;
}) {
  if (avg == null) return null;
  return (
    <span
      className={cn("inline-flex items-baseline gap-1 rounded-md bg-white/5 font-semibold tabular-nums", size === "lg" ? "px-2.5 py-1 text-2xl" : "px-1.5 py-0.5 text-xs", className)}
      title={count != null ? `FlicksPicks score from ${count} rating${count === 1 ? "" : "s"}` : "FlicksPicks score"}
    >
      <span className={scoreTone(avg)}>{formatScore(avg)}</span>
      {count != null && <span className={cn("font-normal text-muted-foreground", size === "lg" ? "text-xs" : "text-[10px]")}>({count})</span>}
    </span>
  );
}
