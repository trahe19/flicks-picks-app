"use client";

import { DraftRoom } from "@/components/draft/DraftRoom";
import { DraftRealtimeSync } from "@/components/draft/DraftRealtimeSync";
import { pickMovie } from "./actions";
import type { DraftBoardState } from "@/types";

interface DraftBoardClientProps {
  state: DraftBoardState;
  currentUserId: string;
  draftId: string;
  guildId: string;
  guildName: string;
}

export function DraftBoardClient({
  state,
  currentUserId,
  draftId,
  guildId,
  guildName,
}: DraftBoardClientProps) {
  async function handlePick(movieId: string): Promise<{ error?: string }> {
    return await pickMovie(draftId, guildId, movieId);
  }

  return (
    <>
      <DraftRealtimeSync draftId={draftId} />
      <DraftRoom
        state={state}
        currentUserId={currentUserId}
        guildName={guildName}
        onPick={handlePick}
      />
    </>
  );
}
