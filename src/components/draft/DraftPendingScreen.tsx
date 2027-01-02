import { Clock, Users, Film, SkipForward } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DraftCountdown, LocalDateTime } from "@/components/draft/DraftCountdown";
import { AddToCalendar } from "@/components/draft/AddToCalendar";
import { DraftLobbyControls } from "@/components/draft/DraftLobbyControls";
import type { Draft } from "@/types";
import type { Profile } from "@/types/critic";
import { ProfileLink } from "@/components/profile/ProfileLink";

type Participant = Pick<Profile, "id" | "display_name" | "avatar_url">;

interface DraftPendingScreenProps {
  draft: Draft;
  guildId: string;
  guildName: string;
  participants: Participant[];
  isOwner: boolean;
  draftUrl: string;
}

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

export function DraftPendingScreen({ draft, guildId, guildName, participants, isOwner, draftUrl }: DraftPendingScreenProps) {
  const byId = Object.fromEntries(participants.map((p) => [p.id, p]));
  const pickLabel =
    draft.time_per_pick_seconds < 60 ? `${draft.time_per_pick_seconds}s per pick` : `${draft.time_per_pick_seconds / 60} min per pick`;

  return (
    <div className="flex flex-col items-center gap-8 py-6">
      <div className="space-y-4 text-center">
        <h2 className="text-2xl font-bold">{guildName} Draft</h2>
        {draft.scheduled_at ? (
          <>
            <p className="text-muted-foreground">
              <LocalDateTime iso={draft.scheduled_at} />
            </p>
            <DraftCountdown guildId={guildId} draftId={draft.id} scheduledAt={draft.scheduled_at} />
            <p className="text-xs text-muted-foreground">The draft starts automatically at this time. Keep this page open.</p>
            <AddToCalendar title={`${guildName} draft (FlicksPicks)`} scheduledAt={draft.scheduled_at} url={draftUrl} />
          </>
        ) : (
          <p className="text-muted-foreground">
            {isOwner ? "Set a draft date and time below so everyone can plan for it." : "The commissioner hasn't set a draft time yet."}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-muted-foreground">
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
          {pickLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <Users className="size-4" />
          {draft.draft_order.length} critics
        </span>
      </div>

      {isOwner ? (
        <DraftLobbyControls
          guildId={guildId}
          draftId={draft.id}
          scheduledAt={draft.scheduled_at}
          timePerPick={draft.time_per_pick_seconds}
          order={draft.draft_order}
          participants={participants}
        />
      ) : (
        <div className="glass-card w-full max-w-sm overflow-hidden rounded-xl">
          <div className="border-b border-white/8 px-4 py-2.5">
            <p className="eyebrow text-muted-foreground">Draft order</p>
          </div>
          <div className="divide-y divide-white/5">
            {draft.draft_order.map((id, pos) => {
              const p = byId[id] ?? { id, display_name: `Critic ${pos + 1}`, avatar_url: null };
              return (
                <div key={id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground">{pos + 1}</span>
                  <Avatar className="size-7 shrink-0">
                    <AvatarImage src={p.avatar_url ?? undefined} />
                    <AvatarFallback className="text-xs">{initials(p.display_name)}</AvatarFallback>
                  </Avatar>
                  <ProfileLink id={id} className="text-sm">{p.display_name}</ProfileLink>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="glass-card w-full max-w-xl space-y-1.5 rounded-xl px-4 py-3 text-xs text-muted-foreground">
        <p className="text-sm font-semibold text-foreground">How the draft works</p>
        <p>• Take turns picking movies that haven&apos;t opened yet. Once a movie is taken, it&apos;s gone.</p>
        {draft.format === "snake" && <p>• Snake order: the order reverses every round, so the last pick gets back-to-back picks.</p>}
        <p>• Queue movies ahead of time. If your clock runs out, you get your top queued movie (or the most anticipated one left).</p>
        <p>• You draft one movie per month left in the season plus your backlot reserves: bench movies that don&apos;t score unless you start them.</p>
      </div>
    </div>
  );
}
