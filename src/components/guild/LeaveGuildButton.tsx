"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leaveGuildAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";

export function LeaveGuildButton({ guildId }: { guildId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (!confirm("Leave this guild?")) return;
          start(async () => {
            const r = await leaveGuildAction(guildId);
            if (r.error) setError(r.error);
            else router.push("/dashboard");
          });
        }}
      >
        <LogOut className="mr-1.5 size-4" /> Leave guild
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
