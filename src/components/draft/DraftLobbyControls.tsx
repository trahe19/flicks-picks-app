"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StartDraftButton } from "@/components/guild/StartDraftButton";
import { rescheduleDraftAction, updateDraftSettingsAction } from "@/app/(app)/guilds/[guildId]/actions";
import { toLocalInput } from "@/components/draft/dateInput";

interface Participant {
  id: string;
  display_name: string;
}

/** Owner-only lobby tools: when, how long per pick, and the order. */
export function DraftLobbyControls({
  guildId,
  draftId,
  scheduledAt,
  timePerPick,
  order,
  participants,
}: {
  guildId: string;
  draftId: string;
  scheduledAt: string | null;
  timePerPick: number;
  order: string[];
  participants: Participant[];
}) {
  const router = useRouter();
  const [when, setWhen] = useState(scheduledAt ? toLocalInput(scheduledAt) : "");
  const [pickTime, setPickTime] = useState(String(timePerPick));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const name = (id: string) => participants.find((p) => p.id === id)?.display_name ?? "Critic";

  function run(fn: () => Promise<{ error?: string }>, ok: string) {
    setError(null);
    setSaved(null);
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else {
        setSaved(ok);
        router.refresh();
      }
    });
  }

  function move(i: number, dir: -1 | 1) {
    const next = [...order];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    run(() => updateDraftSettingsAction(guildId, draftId, { draft_order: next }), "Order updated.");
  }

  return (
    <div className="glass-card w-full max-w-xl space-y-5 rounded-xl p-5">
      <p className="text-sm font-semibold">Commissioner tools</p>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="draft-when">Draft date &amp; time (your time zone)</Label>
          <Input id="draft-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </div>
        <Button
          variant="outline"
          disabled={pending || !when}
          onClick={() => run(() => rescheduleDraftAction(guildId, draftId, new Date(when).toISOString()), "Draft time saved.")}
        >
          Save time
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="pick-time">Time per pick</Label>
          <select
            id="pick-time"
            value={pickTime}
            onChange={(e) => setPickTime(e.target.value)}
            className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
          >
            {[30, 45, 60, 90, 120, 180].map((s) => (
              <option key={s} value={s} className="bg-background">
                {s < 60 ? `${s} seconds` : `${s / 60} minute${s > 60 ? "s" : ""}`}
                {s === 90 ? " (recommended)" : ""}
              </option>
            ))}
          </select>
        </div>
        <Button
          variant="outline"
          disabled={pending || Number(pickTime) === timePerPick}
          onClick={() => run(() => updateDraftSettingsAction(guildId, draftId, { time_per_pick_seconds: Number(pickTime) }), "Pick time saved.")}
        >
          Save
        </Button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Draft order</Label>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run(() => updateDraftSettingsAction(guildId, draftId, { randomize: true }), "Order shuffled.")}
          >
            <Shuffle className="mr-1.5 size-3.5" /> Randomize
          </Button>
        </div>
        <ol className="divide-y rounded-lg border">
          {order.map((id, i) => (
            <li key={id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className="w-5 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="flex-1 truncate">{name(id)}</span>
              <Button size="icon" variant="ghost" className="size-7" disabled={pending || i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                disabled={pending || i === order.length - 1}
                onClick={() => move(i, 1)}
                aria-label="Move down"
              >
                <ArrowDown className="size-3.5" />
              </Button>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">Anyone who joins before the draft starts is added to the end.</p>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {saved && <p className="text-sm text-primary">{saved}</p>}

      <div className="flex items-center justify-between border-t pt-4">
        <p className="text-xs text-muted-foreground">Everyone ready early? Start without waiting.</p>
        <StartDraftButton guildId={guildId} draftId={draftId} />
      </div>
    </div>
  );
}
