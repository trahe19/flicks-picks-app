"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { createSimulationAction } from "@/app/(app)/admin/simulate/actions";

const MONTHS = ["April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function SimulationForm({ season, latestMonth }: { season: number; latestMonth: number }) {
  const [state, action, pending] = useActionState(createSimulationAction, null);
  const months = MONTHS.map((label, i) => ({ label, value: i + 4 })).filter((m) => m.value <= latestMonth);
  const field = "mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm";
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="season" value={season} />
      <label className="text-sm font-medium">
        Start month
        <select name="startMonth" className={field} defaultValue={months[0]?.value}>
          {months.map((m) => (
            <option key={m.value} value={m.value}>{m.label} {season}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium">
        Bots to play against
        <input name="bots" type="number" min={1} max={11} defaultValue={5} className={field} />
      </label>
      <fieldset className="text-sm sm:col-span-2">
        <legend className="font-medium">Draft</legend>
        <label className="mt-2 flex items-start gap-2">
          <input type="radio" name="draft" value="live" defaultChecked className="mt-1" />
          <span><span className="font-medium">I&apos;ll draft live</span> in the draft room against the bots (they pick instantly).</span>
        </label>
        <label className="mt-1 flex items-start gap-2">
          <input type="radio" name="draft" value="auto" className="mt-1" />
          <span><span className="font-medium">Auto-draft for me</span> and skip straight to the season.</span>
        </label>
      </fieldset>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="talent" defaultChecked /> Include actors &amp; directors
      </label>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending || months.length === 0}>
          {pending ? "Setting up…" : "Start simulation"}
        </Button>
        {state?.error && <p className="mt-2 text-sm text-destructive">{state.error}</p>}
      </div>
    </form>
  );
}
