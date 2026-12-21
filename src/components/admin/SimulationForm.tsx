"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { createSimulationAction } from "@/app/(app)/admin/simulate/actions";
import { startSimulationAction } from "@/app/(app)/simulate/actions";

const MONTHS = ["April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function SimulationForm({
  seasons,
  thisYear,
  thisMonth,
  mode = "user",
  lockedNote,
}: {
  seasons: number[];
  thisYear: number;
  thisMonth: number;
  mode?: "admin" | "user";
  lockedNote?: string;
}) {
  const [state, action, pending] = useActionState(mode === "admin" ? createSimulationAction : startSimulationAction, null);
  const [season, setSeason] = useState(seasons[0]);
  const [who, setWho] = useState<"bots" | "friends">("bots");
  const latestMonth = season < thisYear ? 12 : thisMonth;
  const months = MONTHS.map((label, i) => ({ label, value: i + 4 })).filter((m) => m.value <= latestMonth);
  const field = "mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm";
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-medium sm:col-span-2">
        Season
        <select name="season" className={field} value={season} onChange={(e) => setSeason(Number(e.target.value))}>
          {seasons.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {lockedNote && <span className="mt-1 block text-xs font-normal text-muted-foreground">{lockedNote}</span>}
      </label>
      <label className="text-sm font-medium">
        Start month
        <select name="startMonth" className={field} defaultValue={months[0]?.value}>
          {months.map((m) => (
            <option key={m.value} value={m.value}>{m.label} {season}</option>
          ))}
        </select>
      </label>
      <fieldset className="text-sm sm:col-span-2">
        <legend className="font-medium">Who&apos;s playing</legend>
        <label className="mt-2 flex items-start gap-2">
          <input type="radio" name="who" value="bots" checked={who === "bots"} onChange={() => setWho("bots")} className="mt-1" />
          <span><span className="font-medium">Just me, against bots.</span> Bots pick instantly.</span>
        </label>
        <label className="mt-1 flex items-start gap-2">
          <input type="radio" name="who" value="friends" checked={who === "friends"} onChange={() => setWho("friends")} className="mt-1" />
          <span>
            <span className="font-medium">Me and friends.</span> You get an invite code to share. Everyone drafts live together, then you move the
            calendar a month at a time and the real {season} results score it.
          </span>
        </label>
      </fieldset>
      <label className="text-sm font-medium">
        {who === "friends" ? "Bots to fill extra seats (optional)" : "Bots to play against"}
        <input key={who} name="bots" type="number" min={who === "friends" ? 0 : 1} max={11} defaultValue={who === "friends" ? 0 : 5} className={field} />
      </label>
      {who === "bots" && (
        <fieldset className="text-sm sm:col-span-2">
          <legend className="font-medium">Draft</legend>
          <label className="mt-2 flex items-start gap-2">
            <input type="radio" name="draft" value="live" defaultChecked className="mt-1" />
            <span><span className="font-medium">I&apos;ll draft live</span> in the draft room against the bots.</span>
          </label>
          <label className="mt-1 flex items-start gap-2">
            <input type="radio" name="draft" value="auto" className="mt-1" />
            <span><span className="font-medium">Auto-draft for me</span> and skip straight to the season.</span>
          </label>
        </fieldset>
      )}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="talent" defaultChecked /> Include actors &amp; directors
      </label>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending || months.length === 0}>
          {pending ? "Setting up…" : who === "friends" ? "Create guild and get invite code" : "Start simulation"}
        </Button>
        {state?.error && <p className="mt-2 text-sm text-destructive">{state.error}</p>}
      </div>
    </form>
  );
}
