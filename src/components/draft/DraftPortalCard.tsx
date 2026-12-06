"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Play, Calendar } from "lucide-react";

interface DraftPortalCardProps {
  draft: {
    id: string;
    status: "pending" | "active" | "completed" | "cancelled";
    scheduled_at: string | null;
  } | null;
  guildId: string;
}

function getSecondsUntil(scheduledAt: string | null) {
  if (!scheduledAt) return null;
  const ms = new Date(scheduledAt).getTime() - Date.now();
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : null;
}

function formatCountdown(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours || days) parts.push(`${String(hours).padStart(2, "0")}h`);
  parts.push(`${String(minutes).padStart(2, "0")}m`);
  parts.push(`${String(secs).padStart(2, "0")}s`);
  return parts.join(" ");
}

export default function DraftPortalCard({ draft, guildId }: DraftPortalCardProps) {
  const scheduledSeconds = useMemo(() => getSecondsUntil(draft?.scheduled_at ?? null), [draft?.scheduled_at]);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(scheduledSeconds);

  useEffect(() => {
    if (scheduledSeconds === null) {
      setTimeRemaining(null);
      return;
    }

    setTimeRemaining(scheduledSeconds);
    const interval = setInterval(() => {
      setTimeRemaining(getSecondsUntil(draft?.scheduled_at ?? null));
    }, 1000);

    return () => clearInterval(interval);
  }, [draft?.scheduled_at, scheduledSeconds]);

  const scheduledDate = draft?.scheduled_at ? new Date(draft.scheduled_at) : null;
  const draftIsReady = draft?.status === "active" || (draft?.status === "pending" && timeRemaining !== null && timeRemaining <= 0);
  const hasDraft = Boolean(draft);
  const hasScheduled = Boolean(draft?.scheduled_at);
  const isPending = draft?.status === "pending";

  const buttonLabel = hasDraft
    ? draft?.status === "active"
      ? "Enter Draft Portal"
      : draft?.status === "completed"
      ? "View Draft Results"
      : draftIsReady
      ? "Enter Draft Portal"
      : "Draft Portal Locked"
    : "No Draft Scheduled";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Play className="size-4" />
          Draft Portal
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2 text-sm">
          {hasDraft ? (
            <>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="size-4" />
                <span>
                  {hasScheduled
                    ? `Draft scheduled for ${scheduledDate?.toLocaleString()}`
                    : "Draft date not set by the commissioner yet."}
                </span>
              </div>
              {isPending && hasScheduled && timeRemaining !== null && !draftIsReady ? (
                <div className="rounded-lg border border-border bg-muted p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Countdown to draft</p>
                  <p className="text-lg font-semibold">{formatCountdown(timeRemaining)}</p>
                </div>
              ) : null}
              {draft?.status === "active" ? (
                <p className="text-sm text-muted-foreground">The draft is live. Enter the portal to make your picks.</p>
              ) : draft?.status === "completed" ? (
                <p className="text-sm text-muted-foreground">This draft has completed. Review the results in the portal.</p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Once the commissioner schedules the draft, each critic will be able to enter the portal here.
            </p>
          )}
        </div>

        {hasDraft && draft && !(!draftIsReady && draft.status === "pending") && draft.status !== "cancelled" ? (
          <Button asChild size="sm" className="w-full">
            <Link href={`/guilds/${guildId}/draft`}>{buttonLabel}</Link>
          </Button>
        ) : (
          <Button size="sm" className="w-full" disabled>
            {buttonLabel}
          </Button>
        )}

        {draft?.status === "cancelled" ? (
          <p className="text-xs text-muted-foreground">The draft has been cancelled by the commissioner.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
