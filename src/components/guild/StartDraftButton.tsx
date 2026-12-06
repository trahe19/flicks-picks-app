"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { startDraftAction } from "@/app/(app)/guilds/[guildId]/actions";

interface StartDraftButtonProps {
  guildId: string;
  draftId: string;
  size?: "sm" | "default" | "lg";
}

export function StartDraftButton({ guildId, draftId, size = "sm" }: StartDraftButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
    setLoading(true);
    setError(null);
    const result = await startDraftAction(guildId, draftId);
    if (result.error) {
      setError(result.error);
      setLoading(false);
      return;
    }
    router.push(`/guilds/${guildId}/draft`);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size={size} onClick={handleStart} disabled={loading} style={{ color: "var(--neon-cyan)", borderColor: "var(--neon-cyan)" }} variant="outline">
        <Play className="size-4 mr-1.5" />
        {loading ? "Starting…" : "Start Draft"}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
