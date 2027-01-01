"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { updateGuildAction } from "@/app/(app)/guilds/[guildId]/actions";

const TYPES = [
  { key: "snake", label: "Snake", hint: "Order flips every round · Recommended" },
  { key: "linear", label: "Linear", hint: "Same order every round" },
] as const;

/** Snake or linear, picked right in the Draft section (until the draft starts). */
export function DraftTypePicker({ guildId, initial, canEdit }: { guildId: string; initial: string; canEdit: boolean }) {
  const [type, setType] = useState(initial === "linear" ? "linear" : "snake");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const current = TYPES.find((t) => t.key === type)!;
  if (!canEdit) return <span>{current.label} <span className="text-muted-foreground">· {current.hint}</span></span>;
  return (
    <div className="space-y-1">
      <div className="inline-flex rounded-full border p-0.5">
        {TYPES.map((t) => (
          <button
            key={t.key}
            type="button"
            disabled={pending}
            onClick={() => {
              if (t.key === type) return;
              const prev = type;
              setType(t.key);
              start(async () => {
                const r = await updateGuildAction(guildId, { draft_format: t.key });
                if (r.error) {
                  setType(prev);
                  setError(r.error);
                } else setError(null);
              });
            }}
            className={cn("rounded-full px-3 py-1 text-xs font-medium transition", type === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{current.hint}</p>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
