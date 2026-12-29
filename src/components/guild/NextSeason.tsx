"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { startNextSeasonAction } from "@/app/(app)/guilds/[guildId]/actions";

/** Shown once a season is over: the commissioner opens the next one. */
export function NextSeason({ guildId, season, dynasty, isOwner }: { guildId: string; season: number; dynasty: boolean; isOwner: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <section className="space-y-2 border-l-2 border-primary pl-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">The {season} season is in the books</p>
      {isOwner ? (
        <>
          <p className="text-sm text-muted-foreground">
            {dynasty
              ? `Start ${season + 1} and everyone keeps their actors and directors. Movies are drafted fresh, worst record picks first, and any future movie joins its owner's roster.`
              : `Start ${season + 1} with the same members. Everyone drafts a fresh roster.`}
          </p>
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await startNextSeasonAction(guildId);
                if (r.error) setError(r.error);
                else router.refresh();
              })
            }
          >
            {pending ? "Starting…" : `Start the ${season + 1} season`}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Waiting on the commissioner to start the {season + 1} season.</p>
      )}
    </section>
  );
}
