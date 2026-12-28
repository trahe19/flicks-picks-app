"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Film, Share2, Trophy } from "lucide-react";
import type { DraftPickWithMovie } from "@/types";

const REDIRECT_SECONDS = 10;

interface DraftCompleteScreenProps {
  guildId: string;
  myPicks: DraftPickWithMovie[];
  /** true when the draft finished while this person was in the room → auto-redirect. */
  autoRedirect: boolean;
  onViewBoard: () => void;
}

/**
 * Shown when the draft ends: your roster at a glance, then off to the guild dashboard.
 * Auto-redirects only for people who watched it finish; anyone opening a finished
 * draft later just sees the buttons.
 */
export function DraftCompleteScreen({ guildId, myPicks, autoRedirect, onViewBoard }: DraftCompleteScreenProps) {
  const router = useRouter();
  const dashboard = `/guilds/${guildId}`;
  const [secondsLeft, setSecondsLeft] = useState(REDIRECT_SECONDS);
  const [sharing, setSharing] = useState(false);
  const [stopped, setStopped] = useState(false);
  // The draft card (picks + grade): share the image where phones allow it, otherwise open it.
  const shareCard = async () => {
    setStopped(true);
    setSharing(true);
    const url = `/api/draft-card/${guildId}`;
    try {
      const blob = await fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject()));
      const file = new File([blob], "flickspicks-draft.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: "My FlicksPicks draft" });
      else window.open(url, "_blank");
    } catch {
      /* cancelled or not ready */
    } finally {
      setSharing(false);
    }
  };

  useEffect(() => {
    if (!autoRedirect || stopped) return;
    if (secondsLeft <= 0) {
      router.push(dashboard);
      return;
    }
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [autoRedirect, stopped, secondsLeft, router, dashboard]);

  return (
    <div className="glass-card mx-auto max-w-3xl space-y-6 rounded-2xl p-6 text-center sm:p-10">
      <div className="space-y-2">
        <Trophy className="mx-auto size-10 text-primary" />
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold">Draft complete</h2>
        <p className="text-sm text-muted-foreground">
          Your roster is locked in. Monthly matchups start now, and points come from what your movies earn.
        </p>
      </div>

      {myPicks.length > 0 && (
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your roster</p>
          <ul className="flex flex-wrap justify-center gap-3">
            {myPicks.map((p) => (
              <li key={p.id} className="w-20 sm:w-24">
                <div className="aspect-2/3 overflow-hidden rounded-md border border-white/10 bg-white/5">
                  {p.movie.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.movie.poster_url} alt={p.movie.title} className="size-full object-cover" />
                  ) : (
                    <Film className="m-auto mt-8 size-6 opacity-30" />
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-[10px] leading-tight">{p.movie.title}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <button onClick={shareCard} disabled={sharing} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          <Share2 className="size-4" /> {sharing ? "Making your card…" : "Share your draft card"}
        </button>
        <Link href={dashboard} className="rounded-full border border-white/15 px-5 py-2.5 text-sm hover:bg-white/8">
          Go to your guild{autoRedirect && !stopped ? ` (${secondsLeft})` : ""}
        </Link>
        <button onClick={onViewBoard} className="rounded-md border border-white/15 px-5 py-2.5 text-sm hover:bg-white/8">
          View the draft board
        </button>
      </div>
    </div>
  );
}
