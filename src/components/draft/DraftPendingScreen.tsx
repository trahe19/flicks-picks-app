"use client";

import { Clock, Users, Film, SkipForward } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StartDraftButton } from "@/components/guild/StartDraftButton";
import type { Draft } from "@/types";
import type { Profile } from "@/types/critic";

type Participant = Pick<Profile, "id" | "display_name" | "avatar_url">;

interface DraftPendingScreenProps {
  draft: Draft;
  guildId: string;
  guildName: string;
  participants: Participant[];
  isOwner: boolean;
}

function getInitials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

export function DraftPendingScreen({
  draft,
  guildId,
  guildName,
  participants,
  isOwner,
}: DraftPendingScreenProps) {
  const participantMap = Object.fromEntries(participants.map((p) => [p.id, p]));

  return (
    <div className="flex flex-col items-center gap-8 py-12">
      {/* Hero */}
      <div className="text-center space-y-2">
        <div className="flex items-center justify-center size-16 rounded-full bg-[var(--neon-cyan)]/10 border border-[var(--neon-cyan)]/30 mx-auto mb-4">
          <Film className="size-8" style={{ color: "var(--neon-cyan)" }} />
        </div>
        <h2 className="text-2xl font-bold">{guildName} Draft</h2>
        <p className="text-muted-foreground text-sm">
          Waiting to start · Season {draft.season_year}
        </p>
      </div>

      {/* Details row */}
      <div className="flex items-center gap-6 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <SkipForward className="size-4" />
          <span className="capitalize">{draft.format} draft</span>
        </span>
        <span className="flex items-center gap-1.5">
          <Film className="size-4" />
          {draft.rounds} rounds
        </span>
        <span className="flex items-center gap-1.5">
          <Clock className="size-4" />
          {draft.time_per_pick_seconds}s per pick
        </span>
        <span className="flex items-center gap-1.5">
          <Users className="size-4" />
          {draft.draft_order.length} critics
        </span>
      </div>

      {/* Draft order */}
      <div className="glass-card rounded-xl overflow-hidden w-full max-w-sm">
        <div className="px-4 py-2.5 border-b border-white/8">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Draft Order
          </p>
        </div>
        <div className="divide-y divide-white/5">
          {draft.draft_order.map((criticId, pos) => {
            const p = participantMap[criticId] ?? {
              id: criticId,
              display_name: `Critic ${pos + 1}`,
              avatar_url: null,
            };
            const initials = getInitials(p.display_name);
            return (
              <div key={criticId} className="flex items-center gap-3 px-4 py-2.5">
                <span className="text-xs text-muted-foreground w-4 tabular-nums shrink-0">
                  {pos + 1}
                </span>
                <Avatar className="size-7 shrink-0">
                  <AvatarImage src={p.avatar_url ?? undefined} />
                  <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                </Avatar>
                <span className="text-sm">{p.display_name}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick rules */}
      <div className="glass-card rounded-xl w-full max-w-sm px-4 py-3 text-xs text-muted-foreground space-y-1.5">
        <p className="font-semibold text-foreground text-sm">How the draft works</p>
        <p>• Take turns picking movies from this season&apos;s upcoming releases. Once a movie is taken, it&apos;s gone.</p>
        {draft.format === "snake" && <p>• Snake order: the pick order reverses every round, so last pick gets back-to-back picks.</p>}
        <p>• Bookmark movies to your queue — if your {draft.time_per_pick_seconds}s clock runs out, you get your top queued movie (or the most anticipated one left).</p>
        <p>• Anyone who joins the guild before the draft starts is added to the end of the order.</p>
      </div>

      {/* Owner CTA */}
      {isOwner ? (
        <div className="flex flex-col items-center gap-2">
          <StartDraftButton guildId={guildId} draftId={draft.id} size="lg" />
          <p className="text-xs text-muted-foreground">
            Only you (the owner) can start the draft. All members will be able to pick once it begins.
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Waiting for the guild owner to start the draft…
        </p>
      )}
    </div>
  );
}
