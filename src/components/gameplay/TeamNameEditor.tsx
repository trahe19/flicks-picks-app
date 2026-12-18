"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setTeamNameAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";

/** Your team's name in this guild (shown in standings, matchups and the activity feed). */
export function TeamNameEditor({ guildId, teamName, fallback }: { guildId: string; teamName: string | null; fallback: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(teamName ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <h2 className="text-xl font-bold">{teamName?.trim() || fallback}</h2>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setEditing(true)}>
          <Pencil className="mr-1 size-3" /> {teamName ? "Rename" : "Name your team"}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await setTeamNameAction(guildId, value);
          if (r.error) setError(r.error);
          else setEditing(false);
        });
      }}
    >
      <Input value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} placeholder="e.g. Reel Housewives" className="h-8 w-56" autoFocus />
      <Button size="sm" type="submit" disabled={pending}>
        Save
      </Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      {error && <p className="w-full text-xs text-destructive">{error}</p>}
    </form>
  );
}
