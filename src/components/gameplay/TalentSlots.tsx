"use client";

import { useState, useTransition } from "react";
import { Clapperboard, Lock, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatRelease } from "@/components/gameplay/MiniPoster";
import { setTalentLineupAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { TalentSlotView } from "@/services/talent.service";
import { roleLabel, talentShare } from "@/utils/talent";

/** A month's actor/director slots inside the My Team month card. */
export function TalentSlots({ guildId, views }: { guildId: string; views: TalentSlotView[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!views.length) return null;

  return (
    <div className="mt-3 space-y-2 border-t pt-3">
      {views.map((v) => {
        const Icon = v.role === "actor" ? User : Clapperboard;
        return (
          <div key={v.role} className="space-y-1.5">
            {Array.from({ length: v.slots }).map((_, i) => {
              const current = v.starters[i];
              const others = v.candidates.filter((c) => !v.starters.some((s, j) => j !== i && s.person_id === c.person_id));
              return (
                <div key={i} className={cn("flex items-center gap-2 rounded-lg p-2 text-sm", current ? "bg-primary/10" : "bg-muted/30")}>
                  <Icon className="size-4 shrink-0 text-primary" />
                  <span className="w-16 shrink-0 text-xs uppercase tracking-wider text-muted-foreground">{v.role === "actor" ? "Actor" : "Director"}</span>
                  {v.candidates.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No {v.role} of yours has a release this month</span>
                  ) : v.locked || others.length <= 1 ? (
                    <span className="min-w-0 flex-1 truncate">
                      {current ? (
                        <>
                          {current.name}
                          <span className="text-xs text-muted-foreground">
                            {" · "}
                            {current.movies.map((m) => `${m.title} (${roleLabel(v.role, m.billing)}, ${Math.round(talentShare(v.role, m.billing) * 100)}%) ${formatRelease(m.release_date)}`).join(" · ")}
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </span>
                  ) : (
                    <select
                      className="h-8 w-0 min-w-0 flex-1 truncate rounded-md border bg-transparent px-2 text-sm"
                      value={current?.person_id ?? ""}
                      disabled={pending}
                      onChange={(e) => {
                        const ids = v.starters.map((s) => s.person_id);
                        ids[i] = e.target.value;
                        setError(null);
                        start(async () => {
                          const r = await setTalentLineupAction(guildId, v.month, v.role, ids.filter(Boolean));
                          if (r.error) setError(r.error);
                        });
                      }}
                    >
                      {others.map((c) => (
                        <option key={c.person_id} value={c.person_id} className="bg-background">
                          {c.name} · {c.movies.map((m) => `${m.title} (${roleLabel(v.role, m.billing)})`).join(", ")}
                        </option>
                      ))}
                    </select>
                  )}
                  {v.locked && v.candidates.length > 0 && <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Locked" />}
                </div>
              );
            })}
          </div>
        );
      })}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
