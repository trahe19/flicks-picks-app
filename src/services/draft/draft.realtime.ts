"use client";

import { createClient } from "@/lib/supabase/client";
import { USE_MOCK } from "@/lib/flags";

/**
 * Subscribes to live changes for one draft: new picks and draft status
 * changes (pending → active → completed). Calls `onChange` for each event.
 * Returns an unsubscribe function. No-op in mock mode.
 *
 * RLS: Realtime only delivers rows the signed-in user can SELECT, so
 * critics only receive events for drafts in guilds they belong to.
 */
export function subscribeToDraft(draftId: string, onChange: () => void): () => void {
  if (USE_MOCK) return () => {};

  const supabase = createClient();
  const channel = supabase
    .channel(`draft:${draftId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "draft_picks", filter: `draft_id=eq.${draftId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "drafts", filter: `id=eq.${draftId}` },
      onChange
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
