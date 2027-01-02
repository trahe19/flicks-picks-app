import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CreateDraftDialog } from "@/components/guild/CreateDraftDialog";
import { DraftCountdown, LocalDateTime } from "@/components/draft/DraftCountdown";
import { ShareInvite } from "@/components/guild/ShareInvite";
import type { InviteInfo } from "@/utils/invite";
import { cn } from "@/lib/utils";
import type { Draft } from "@/types";

interface NextStepCardProps {
  guildId: string;
  isOwner: boolean;
  criticCount: number;
  invite: InviteInfo;
  draft: Draft | null;
  seasonYear: number;
  benchSize?: number;
  talentPicks?: number;
  /** The guild's date (a practice guild has its own calendar). */
  today?: string;
}

/** Season checklist: tells every critic exactly what happens next. */
export function NextStepCard({ guildId, isOwner, criticCount, invite, draft, seasonYear, benchSize, talentPicks, today }: NextStepCardProps) {
  const steps = [
    { label: "Invite at least one friend", done: criticCount >= 2 },
    { label: "Schedule the draft", done: !!draft },
    { label: "Draft your movies", done: draft?.status === "completed" },
    { label: "Play monthly matchups", done: false },
  ];
  const current = steps.findIndex((s) => !s.done);

  let headline: string;
  let body: React.ReactNode;
  let action: React.ReactNode = null;

  if (draft?.status === "active") {
    headline = "The draft is live!";
    body = "Head to the draft room — picks are on the clock.";
    action = (
      <Button asChild>
        <Link href={`/guilds/${guildId}/draft`}>Enter draft room <ArrowRight className="size-4 ml-1" /></Link>
      </Button>
    );
  } else if (draft?.status === "completed") {
    headline = "Season in progress";
    body = "Pick who starts each month before your movies hit theaters. Scores update daily.";
    action = (
      <Button asChild>
        <Link href={`/guilds/${guildId}/lineup`}>Set your lineup <ArrowRight className="size-4 ml-1" /></Link>
      </Button>
    );
  } else if (criticCount < 2) {
    headline = "Invite your friends";
    body = isOwner
      ? "A guild needs at least 2 critics to draft. Send friends your invite link, or add practice bots to try a draft right now."
      : "A guild needs at least 2 critics to draft. Send friends the invite link. Once they sign up or sign in, they join.";
    action = <ShareInvite invite={invite} />;
  } else if (!draft) {
    headline = isOwner ? "Schedule your draft" : "Waiting on the draft";
    body = isOwner
      ? "Pick a date and time. Rounds = one per month left plus your backlot reserve spots (change those in Settings). Friends can keep joining until it starts."
      : "The guild owner will schedule the draft soon.";
    if (isOwner) action = <CreateDraftDialog guildId={guildId} seasonYear={seasonYear} benchSize={benchSize} talentPicks={talentPicks} today={today} />;
  } else {
    headline = "Draft scheduled";
    body = draft.scheduled_at ? (
      <>
        <LocalDateTime iso={draft.scheduled_at} /> · starts in{" "}
        <DraftCountdown guildId={guildId} draftId={draft.id} scheduledAt={draft.scheduled_at} compact />
        {isOwner ? ". Change the time, pick clock or order in the draft room." : ". Queue up movies in the draft room before it starts."}
      </>
    ) : isOwner ? (
      "Set a date and time in the draft room so everyone can plan for it."
    ) : (
      "The commissioner hasn't set a time yet."
    );
    action = (
      <Button asChild>
        <Link href={`/guilds/${guildId}/draft`}>{isOwner ? "Manage draft" : "Open draft room"} <ArrowRight className="size-4 ml-1" /></Link>
      </Button>
    );
  }

  return (
    <Card className="card-glow">
      <CardContent className="p-5 space-y-4">
        {draft?.status !== "completed" && (
        <ol className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {steps.map((s, i) => (
            <li
              key={s.label}
              className={cn(
                "flex items-center gap-1",
                s.done ? "text-primary" : i === current ? "text-foreground font-medium" : "text-muted-foreground"
              )}
            >
              {s.done ? <CheckCircle2 className="size-3.5" /> : <Circle className="size-3.5" />}
              {s.label}
            </li>
          ))}
        </ol>
        )}
        <div>
          <h2 className="text-lg font-semibold">{headline}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{body}</p>
        </div>
        {action}
      </CardContent>
    </Card>
  );
}
