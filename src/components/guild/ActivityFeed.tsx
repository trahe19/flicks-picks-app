import { ArrowLeftRight, CalendarClock, Gavel, Trash2, UserPlus, Film, Ban } from "lucide-react";
import type { ActivityItem } from "@/services/activity.service";

const ICONS: Record<string, typeof Film> = {
  vault_win: Gavel,
  drop: Trash2,
  trade_accepted: ArrowLeftRight,
  trade_completed: ArrowLeftRight,
  trade_vetoed: Ban,
  joined: UserPlus,
  draft_scheduled: CalendarClock,
};

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "Recent Activity" — drafts, Vault claims, drops, trades, joins. */
export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  if (!items.length) return <p className="py-4 text-center text-sm text-muted-foreground">Nothing yet. Moves show up here.</p>;
  return (
    <ul className="divide-y">
      {items.map((i) => {
          const Icon = ICONS[i.kind] ?? Film;
          return (
            <li key={i.id} className="flex gap-3 py-2.5 text-sm">
              <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
              <p className="min-w-0 flex-1">{i.message}</p>
              <span className="shrink-0 text-xs text-muted-foreground">{when(i.created_at)}</span>
            </li>
          );
      })}
    </ul>
  );
}
