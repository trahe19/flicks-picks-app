"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DraftStatusBar }         from "./DraftStatusBar";
import { DraftBoardGrid }          from "./DraftBoardGrid";
import { DraftHistoryFeed }        from "./DraftHistoryFeed";
import { DraftOrderPanel }         from "./DraftOrderPanel";
import { MyDraftRoster }           from "./MyDraftRoster";
import { MoviePlayerPool }         from "./MoviePlayerPool";
import { PickConfirmationDialog }  from "./PickConfirmationDialog";
import type { DraftBoardState } from "@/types";
import type { MovieWithStats } from "@/types/movie";

interface DraftRoomProps {
  state: DraftBoardState;
  currentUserId: string;
  guildName: string;
  onPick: (movieId: string) => Promise<{ error?: string }>;
}

export function DraftRoom({ state, currentUserId, guildName, onPick }: DraftRoomProps) {
  const {
    draft,
    picks,
    currentPickIndex,
    currentCriticId,
    timeRemainingSeconds,
    availableMovies,
    isMyTurn,
    participants,
  } = state;

  // ── Local state ──────────────────────────────────────────────────────────
  const [selectedMovie, setSelectedMovie]   = useState<MovieWithStats | null>(null);
  const [confirmOpen,   setConfirmOpen]     = useState(false);
  const [submitting,    setSubmitting]      = useState(false);
  const [pickError,     setPickError]       = useState<string | null>(null);
  const [queue,         setQueue]           = useState<Set<string>>(new Set());

  // ── Derived data ─────────────────────────────────────────────────────────
  const draftedIds = picks.map((p) => p.movie_id);

  // ── Queue auto-pick: if my clock is about to expire, take my top queued movie
  const queueRef = useRef(queue);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);
  useEffect(() => {
    if (!isMyTurn || draft.status !== "active") return;
    const id = setTimeout(async () => {
      const drafted = new Set(draftedIds);
      const next = [...queueRef.current].find((movieId) => !drafted.has(movieId));
      if (next) await onPick(next);
    }, Math.max(0, (timeRemainingSeconds - 2) * 1000));
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMyTurn, currentPickIndex, draft.status]);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleSelectMovie = useCallback((movie: MovieWithStats) => {
    if (!isMyTurn || submitting) return;
    if (draftedIds.includes(movie.id)) return;
    setSelectedMovie(movie);
    setPickError(null);
    setConfirmOpen(true);
  }, [isMyTurn, submitting, draftedIds]);

  const handleToggleQueue = useCallback((movieId: string) => {
    setQueue((prev) => {
      const next = new Set(prev);
      if (next.has(movieId)) next.delete(movieId);
      else next.add(movieId);
      return next;
    });
  }, []);

  const handleConfirmPick = useCallback(async () => {
    if (!selectedMovie || !isMyTurn || submitting) return;
    setSubmitting(true);
    setPickError(null);
    try {
      const result = await onPick(selectedMovie.id);
      if (result?.error) {
        setPickError(result.error);
        setSubmitting(false);
        return;
      }
      // Remove drafted movie from queue
      setQueue((prev) => {
        const next = new Set(prev);
        next.delete(selectedMovie.id);
        return next;
      });
      setConfirmOpen(false);
      setSelectedMovie(null);
    } catch (err) {
      setPickError(err instanceof Error ? err.message : "Failed to submit pick");
    } finally {
      setSubmitting(false);
    }
  }, [selectedMovie, isMyTurn, submitting, onPick]);

  const handleCancelPick = useCallback(() => {
    if (submitting) return;
    setConfirmOpen(false);
    setSelectedMovie(null);
    setPickError(null);
  }, [submitting]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4">

      {/* ── Status bar ─────────────────────────────────────────────── */}
      <DraftStatusBar
          key={currentPickIndex}
        guildName={guildName}
        draft={draft}
        currentPickIndex={currentPickIndex}
        currentCriticId={currentCriticId}
        timeRemainingSeconds={timeRemainingSeconds}
        isMyTurn={isMyTurn}
        participants={participants}
        currentUserId={currentUserId}
      />

      {/* ── Global error banner ────────────────────────────────────── */}
      {pickError && !confirmOpen && (
        <div className="flex items-center gap-3 rounded-xl px-4 py-3 bg-destructive/12 border border-destructive/30 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span className="flex-1">{pickError}</span>
          <button onClick={() => setPickError(null)} className="shrink-0">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* ── Main 3-column body ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(320px,380px)_280px] gap-4">

        {/* ── Column 1: Draft Board Grid ─────────────────────────── */}
        <div className="flex flex-col gap-4 min-w-0">
          <DraftBoardGrid
            draft={draft}
            picks={picks}
            participants={participants}
            currentPickIndex={currentPickIndex}
            currentUserId={currentUserId}
          />
          <DraftHistoryFeed
            picks={picks}
            currentUserId={currentUserId}
            criticCount={draft.draft_order.length}
          />
        </div>

        {/* ── Column 2: Movie Player Pool ────────────────────────── */}
        <div className="min-w-0">
          <MoviePlayerPool
            movies={availableMovies}
            draftedIds={draftedIds}
            isMyTurn={isMyTurn && draft.status === "active"}
            disabled={submitting}
            queuedIds={queue}
            onToggleQueue={handleToggleQueue}
            onSelectMovie={handleSelectMovie}
          />
        </div>

        {/* ── Column 3: Right sidebar ────────────────────────────── */}
        <div className="flex flex-col gap-4">
          <DraftOrderPanel
            draft={draft}
            participants={participants}
            currentPickIndex={currentPickIndex}
            currentCriticId={currentCriticId}
            currentUserId={currentUserId}
          />
          <MyDraftRoster
            picks={picks}
            currentUserId={currentUserId}
            draft={draft}
          />
        </div>
      </div>

      {/* ── Confirmation dialog ─────────────────────────────────────── */}
      <PickConfirmationDialog
        open={confirmOpen}
        movie={selectedMovie}
        onConfirm={handleConfirmPick}
        onCancel={handleCancelPick}
        isSubmitting={submitting}
        error={pickError}
      />
    </div>
  );
}
