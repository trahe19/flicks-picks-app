"use client";

import { useState, useTransition } from "react";
import { Megaphone, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { setOwnerNoteAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";

/** The commissioner's message to the guild (like ESPN's "League Manager's Note"). */
export function OwnerNote({ guildId, note, isOwner }: { guildId: string; note: string | null; isOwner: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!note && !isOwner) return null;

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Megaphone className="size-3.5" /> Commissioner&apos;s note
          </p>
          {isOwner && !editing && (
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
              <Pencil className="mr-1 size-3.5" /> {note ? "Edit" : "Write one"}
            </Button>
          )}
        </div>
        {editing ? (
          <div className="space-y-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Draft night details, trash talk, house rules…"
              className="w-full rounded-md border bg-transparent p-2 text-sm"
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={pending}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await setOwnerNoteAction(guildId, text);
                    if (r.error) setError(r.error);
                    else setEditing(false);
                  })
                }
              >
                Post
              </Button>
            </div>
          </div>
        ) : note ? (
          <p className="whitespace-pre-line text-sm">{note}</p>
        ) : (
          <p className="text-sm text-muted-foreground">Post a message everyone sees here: draft night plans, house rules, trash talk.</p>
        )}
      </CardContent>
    </Card>
  );
}
