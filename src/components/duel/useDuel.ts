"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { matchAction } from "@/app/actions/duel";
import type { DuelMatch } from "@/utils/duel";

/**
 * A live match: the server's copy, refreshed the moment the row changes (Supabase Realtime) and
 * every couple of seconds as a backup. `now()` is the server's clock, so both players' timers agree.
 */
export function useDuel(id: string, initial: DuelMatch) {
  const [match, setMatch] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const offset = useRef(0);
  const busy = useRef(false);
  const queued = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) {
      queued.current = true;
      return;
    }
    busy.current = true;
    try {
      const sent = Date.now();
      const r = await matchAction(id);
      if (r.match) {
        // Halfway through the round trip is the best guess for when the server read its clock.
        offset.current = r.match.serverNow - (sent + Date.now()) / 2;
        setMatch((m) => (r.match!.version >= m.version || r.match!.status !== m.status ? r.match! : m));
        setError(null);
      } else if (r.error) setError(r.error);
    } finally {
      busy.current = false;
      if (queued.current) {
        queued.current = false;
        void refresh();
      }
    }
  }, [id]);

  // Sync the clock (and the match) as soon as the page is up.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`duel-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "arcade_matches", filter: `id=eq.${id}` }, () => void refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id, refresh]);

  const live = match.status === "pending" || match.status === "active";
  useEffect(() => {
    if (!live) return;
    const iv = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 2500);
    return () => clearInterval(iv);
  }, [live, refresh]);

  const now = useCallback(() => Date.now() + offset.current, []);
  return { match, refresh, now, error };
}
