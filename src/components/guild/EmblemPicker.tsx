"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { GUILD_EMBLEMS, defaultEmblem } from "@/components/brand/GuildEmblem";
import { setEmblemAction } from "@/app/(app)/guilds/[guildId]/actions";

/** The commissioner's emblem choices, as a row of neon signs. Everyone else just sees the current one. */
export function EmblemPicker({ guildId, current, canEdit }: { guildId: string; current: string | null; canEdit: boolean }) {
  const [value, setValue] = useState(current && GUILD_EMBLEMS[current] ? current : defaultEmblem(guildId));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {Object.entries(GUILD_EMBLEMS).map(([key, { icon: Icon, label }]) => (
          <button
            key={key}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={value === key}
            disabled={!canEdit || pending}
            onClick={() =>
              start(async () => {
                const before = value;
                setValue(key);
                setError(null);
                const r = await setEmblemAction(guildId, key);
                if (r.error) {
                  setValue(before);
                  setError(r.error);
                }
              })
            }
            className={cn(
              "flex size-10 items-center justify-center rounded-xl border-2 transition disabled:cursor-default",
              value === key ? "border-primary bg-black/60 text-primary shadow-[0_0_12px_-2px_var(--primary)]" : "border-white/10 text-muted-foreground hover:border-white/30",
              !canEdit && value !== key && "opacity-40",
            )}
          >
            <Icon className="size-5" strokeWidth={1.75} />
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
