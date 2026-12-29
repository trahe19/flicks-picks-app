"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { advanceSimAction, deleteSimAction } from "@/app/(app)/guilds/[guildId]/sim-actions";

interface Props {
  guildId: string;
  simDate: string | null;
  drafted: boolean;
  isOwner: boolean;
}

function pretty(day: string | null): string {
  if (!day) return "—";
  return new Date(`${day.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
}

/** Practice-season controls: the simulated date, and buttons to move it forward. */
export function SimBar({ guildId, simDate, drafted, isOwner }: Props) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const go = (step: "week" | "month" | "end") =>
    start(async () => {
      setMsg(null);
      const r = await advanceSimAction(guildId, step);
      setMsg(r.error ? { text: r.error, error: true } : { text: r.note ?? "Done." });
      // Show the new date, scores and standings right away.
      if (!r.error) router.refresh();
    });

  const remove = () => {
    if (!window.confirm("Delete this simulation and its bots? This can't be undone.")) return;
    start(async () => {
      const r = await deleteSimAction(guildId);
      if (r?.error) setMsg({ text: r.error, error: true });
    });
  };

  return (
    <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-amber-600 dark:text-amber-400">Practice season</p>
          <p className="text-sm">
            It&apos;s <span className="font-semibold">{pretty(simDate)}</span> in this guild.
            {!drafted && " Draft first, then move the calendar forward."}
          </p>
        </div>
        {isOwner && (
          <div className="ml-auto flex flex-wrap gap-2">
            {drafted && (
              <>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => go("week")}>+1 week</Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => go("month")}>Next month</Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => go("end")}>Jump ahead</Button>
              </>
            )}
            <Button size="sm" variant="ghost" disabled={pending} onClick={remove}>Delete sim</Button>
          </div>
        )}
      </div>
      {pending && <p className="mt-2 text-xs text-muted-foreground">Playing out the days (loading real box office can take a minute)…</p>}
      {msg && <p className={`mt-2 text-xs ${msg.error ? "text-destructive" : "text-muted-foreground"}`}>{msg.text}</p>}
      {isOwner && drafted && (
        <p className="mt-2 hidden text-xs text-muted-foreground sm:block">
          Between jumps, set your lineup, bid in the Vault and make trades like a real season. Bids settle on each Wednesday you pass, and a movie&apos;s lineup locks when it opens. Box office counts each movie&apos;s first 4 weeks, estimated from its final total since day-by-day numbers for past years aren&apos;t available.
        </p>
      )}
    </div>
  );
}
