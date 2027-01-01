"use client";

import { DraftRoom } from "@/components/draft/DraftRoom";
import { DraftRealtimeSync } from "@/components/draft/DraftRealtimeSync";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { pickMovie, autoPickAction, getDraftMovieInfo } from "./actions";
import type { DraftBoardState } from "@/types";

interface DraftBoardClientProps {
  state: DraftBoardState;
  currentUserId: string;
  draftId: string;
  guildId: string;
  guildName: string;
  talentSlots?: { actor: number; director: number };
  benchSize?: number;
  asOf?: string;
}

export function DraftBoardClient({
  state,
  currentUserId,
  draftId,
  guildId,
  guildName,
  talentSlots,
  benchSize,
  asOf,
}: DraftBoardClientProps) {
  const router = useRouter();
  const { draft, timeRemainingSeconds, currentPickIndex } = state;

  // When the clock runs out, ask the server to auto-pick for whoever is up.
  // Every open browser does this; the server makes sure only one pick lands.
  useEffect(() => {
    if (draft.status !== "active") return;
    const jitter = 1000 + Math.random() * 1500;
    const id = setTimeout(async () => {
      const { picked } = await autoPickAction(draftId, guildId);
      if (picked) router.refresh();
    }, timeRemainingSeconds * 1000 + jitter);
    return () => clearTimeout(id);
  }, [draft.status, timeRemainingSeconds, currentPickIndex, draftId, guildId, router]);

  async function handlePick(movieId: string): Promise<{ error?: string }> {
    const r = await pickMovie(draftId, guildId, movieId);
    // Pull the fresh board in the background (the room already shows the pick).
    if (!r?.error) router.refresh();
    return r;
  }

  return (
    <>
      <DraftRealtimeSync draftId={draftId} />
      <DraftRoom
        state={state}
        currentUserId={currentUserId}
        guildName={guildName}
        guildId={guildId}
        onPick={handlePick}
        loadMovieInfo={getDraftMovieInfo}
        talentSlots={talentSlots}
        benchSize={benchSize}
        asOf={asOf}
      />
    </>
  );
}
