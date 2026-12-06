"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { subscribeToDraft } from "@/services/draft/draft.realtime";

interface DraftRealtimeSyncProps {
  draftId: string;
}

/**
 * Invisible helper: keeps the draft room in sync for every critic.
 * When anyone picks (or the draft starts/finishes) it re-fetches the
 * server-rendered draft state via router.refresh().
 */
export function DraftRealtimeSync({ draftId }: DraftRealtimeSyncProps) {
  const router = useRouter();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToDraft(draftId, () => {
      // Debounce: a final pick fires both an INSERT and a status UPDATE
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(() => router.refresh(), 250);
    });
    return () => {
      if (pending.current) clearTimeout(pending.current);
      unsubscribe();
    };
  }, [draftId, router]);

  return null;
}
