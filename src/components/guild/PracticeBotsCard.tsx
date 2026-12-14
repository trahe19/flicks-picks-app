"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { addBotsAction, removeBotsAction } from "@/app/(app)/guilds/[guildId]/actions";

interface PracticeBotsCardProps {
  guildId: string;
  botCount: number;
  criticCount: number;
}

/** Owner-only, pre-draft: fill empty seats with bots that draft instantly. */
export function PracticeBotsCard({ guildId, botCount, criticCount }: PracticeBotsCardProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function run(fn: () => Promise<{ error?: string }>) {
    setMessage(null);
    start(async () => {
      const res = await fn();
      if (res.error) setMessage(res.error);
      router.refresh();
    });
  }

  const fillTo = 4;
  const toFill = Math.max(0, fillTo - criticCount);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-1.5">
          <Bot className="size-4" />
          Practice bots
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground text-xs">
          Bots fill empty seats and pick instantly on their turn — handy for a practice draft or a small guild.
          {botCount > 0 && ` This guild has ${botCount} bot${botCount === 1 ? "" : "s"}.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => addBotsAction(guildId, 1))}>
            Add a bot
          </Button>
          {toFill > 1 && (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => addBotsAction(guildId, toFill))}>
              Fill to {fillTo} critics
            </Button>
          )}
          {botCount > 0 && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => removeBotsAction(guildId))}>
              Remove bots
            </Button>
          )}
        </div>
        {message && <p className="text-xs text-destructive">{message}</p>}
      </CardContent>
    </Card>
  );
}
