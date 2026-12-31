"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { AlertCircle, Columns3, LayoutGrid, List, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DraftStatusBar }         from "./DraftStatusBar";
import { DraftBoardGrid }          from "./DraftBoardGrid";
import { DraftHistoryFeed }        from "./DraftHistoryFeed";
import { DraftOrderPanel }         from "./DraftOrderPanel";
import { MyDraftRoster }           from "./MyDraftRoster";
import { MoviePlayerPool }         from "./MoviePlayerPool";
import { PickConfirmationDialog }  from "./PickConfirmationDialog";
import { DraftMovieDetailDialog }  from "./DraftMovieDetailDialog";
import { DraftPlayerList }         from "./DraftPlayerList";
import { DraftCompleteScreen }     from "./DraftCompleteScreen";
import { MonthRoster, MonthLegend } from "./MonthRoster";
import { seasonMonths } from "@/utils/season";
import { parseTalentKey } from "@/utils/talent";
import { useDraftQueue }           from "@/hooks/useDraftQueue";
import type { DraftBoardState } from "@/types";
import type { DraftMovieInfo, MovieWithStats } from "@/types/movie";
import { MobileDraft } from "@/components/draft/MobileDraft";
import { FilmLeader } from "@/components/draft/FilmLeader";

type DraftView = "split" | "board" | "list" | "team";
const SEASON_MONTHS = seasonMonths().map((m) => m.month);

const VIEWS: Array<{ id: DraftView; label: string; icon: typeof Columns3 }> = [
  { id: "split", label: "Draft room", icon: Columns3 },
  { id: "list", label: "Players", icon: List },
  { id: "team", label: "Rosters", icon: Users },
  { id: "board", label: "Draft board", icon: LayoutGrid },
];

interface DraftRoomProps {
  state: DraftBoardState;
  currentUserId: string;
  guildName: string;
  guildId: string;
  onPick: (movieId: string) => Promise<{ error?: string }>;
  /** Trailer / cast / studio for the scouting card (server action). */
  loadMovieInfo: (movieId: string) => Promise<DraftMovieInfo | null>;
  /** Actors and directors each critic drafts (when the guild drafts talent). */
  talentSlots?: { actor: number; director: number };
}

export function DraftRoom({ state, currentUserId, guildName, guildId, onPick, loadMovieInfo, talentSlots }: DraftRoomProps) {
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
  /** Your pick, shown as taken the moment you confirm (before the server answers). */
  const [pending,       setPending]         = useState<string | null>(null);
  // Queue is saved per draft + user, so it survives page reloads.
  const { queue, toggle: handleToggleQueue, remove: removeFromQueue } = useDraftQueue({
    draftId: draft.id,
    userId: currentUserId,
    isDraftOver: draft.status === "completed" || draft.status === "cancelled",
  });

  const [view, setView]                     = useState<DraftView>("split");
  const [openMovieId, setOpenMovieId]       = useState<string | null>(null);
  const [rosterOf, setRosterOf]             = useState<string | null>(null);
  // Auto-redirect only if the draft finishes while this person is watching.
  const [startedActive] = useState(draft.status === "active");
  const [showBoardAfterFinish, setShowBoardAfterFinish] = useState(false);

  // ── Derived data ─────────────────────────────────────────────────────────
  const draftedIds = picks.map((p) => p.movie?.id ?? p.movie_id ?? "");

  // Anticipation rank among what's still available (1 = most anticipated left).
  const { availableSorted, rankById } = useMemo(() => {
    const drafted = new Set(picks.map((p) => p.movie?.id ?? p.movie_id ?? ""));
    if (pending) drafted.add(pending);
    const sorted = availableMovies
      .filter((m) => !drafted.has(m.id))
      .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    return { availableSorted: sorted, rankById: new Map(sorted.map((m, i) => [m.id, i + 1])) };
  }, [availableMovies, picks, pending]);

  // A movie can be opened from the pool or from a drafted slot on the board.
  const openMovie = useMemo(() => {
    if (!openMovieId) return null;
    return (
      availableMovies.find((m) => m.id === openMovieId) ??
      (picks.find((p) => (p.movie?.id ?? p.movie_id) === openMovieId)?.movie as MovieWithStats | undefined) ??
      null
    );
  }, [openMovieId, availableMovies, picks]);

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
    setOpenMovieId(null);
    setSelectedMovie(movie);
    setPickError(null);
    setConfirmOpen(true);
  }, [isMyTurn, submitting, draftedIds]);

  const handleOpenMovie = useCallback((movie: MovieWithStats) => setOpenMovieId(movie.id), []);

  const handleConfirmPick = useCallback(async () => {
    if (!selectedMovie || !isMyTurn || submitting) return;
    const id = selectedMovie.id;
    setSubmitting(true);
    setPickError(null);
    // Close right away and show it as taken; put it back if the server says no.
    setPending(id);
    setConfirmOpen(false);
    setSelectedMovie(null);
    try {
      const result = await onPick(id);
      if (result?.error) {
        setPickError(result.error);
        return;
      }
      removeFromQueue(id);
    } catch (err) {
      setPickError(err instanceof Error ? err.message : "Failed to submit pick");
    } finally {
      setPending(null);
      setSubmitting(false);
    }
  }, [selectedMovie, isMyTurn, submitting, onPick, removeFromQueue]);

  const handleCancelPick = useCallback(() => {
    if (submitting) return;
    setConfirmOpen(false);
    setSelectedMovie(null);
    setPickError(null);
  }, [submitting]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4">
      {/* Opening countdown, once, when the draft has just started. */}
      <FilmLeader draftId={draft.id} show={draft.status === "active" && picks.length === 0} />

      {/* ── Status bar (larger screens; phones get a compact one in MobileDraft) ── */}
      <div className="hidden lg:block">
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
      </div>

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

      {draft.status === "completed" && !showBoardAfterFinish ? (
        <DraftCompleteScreen
          guildId={guildId}
          myPicks={picks.filter((p) => p.critic_id === currentUserId)}
          autoRedirect={startedActive}
          onViewBoard={() => setShowBoardAfterFinish(true)}
        />
      ) : (
        <>
          {/* ── Phones: their own layout ─────────────────────────────── */}
          <MobileDraft
            available={availableSorted}
            rankById={rankById}
            isMyTurn={isMyTurn && draft.status === "active"}
            disabled={submitting}
            queue={queue}
            onToggleQueue={handleToggleQueue}
            onOpenMovie={handleOpenMovie}
            onDraft={handleSelectMovie}
            myPicks={picks
              .filter((pk) => pk.critic_id === currentUserId)
              .map((pk) => ({ id: pk.id, title: pk.movie.title, poster_url: pk.movie.poster_url, release_date: pk.movie.release_date }))}
            months={SEASON_MONTHS}
            rounds={draft.rounds}
            onClockName={draft.status === "active" && currentCriticId && currentCriticId !== currentUserId ? participants.find((x) => x.id === currentCriticId)?.display_name ?? null : null}
            clock={draft.status === "active" ? { key: currentPickIndex, seconds: timeRemainingSeconds, round: Math.floor(currentPickIndex / Math.max(1, draft.draft_order.length)) + 1 } : null}
            board={
              <DraftBoardGrid draft={draft} picks={picks} participants={participants} currentPickIndex={currentPickIndex} currentUserId={currentUserId} variant="poster" onOpenMovie={setOpenMovieId} />
            }
            order={<DraftOrderPanel draft={draft} participants={participants} currentPickIndex={currentPickIndex} currentCriticId={currentCriticId} currentUserId={currentUserId} />}
          />

          {/* ── Larger screens: the full room ───────────────────────────── */}
          <div className="hidden flex-col gap-4 lg:flex">
          {/* ── View switcher ──────────────────────────────────────────── */}
          <div className="flex items-center gap-1 self-start rounded-lg border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Draft room view">
            {VIEWS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                role="tab"
                aria-selected={view === id}
                onClick={() => setView(id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  view === id ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" /> {label}
              </button>
            ))}
          </div>

          {view === "team" && (() => {
            const teamId = rosterOf ?? currentUserId;
            const nameOf = (id: string) => (id === currentUserId ? "You" : participants.find((x) => x.id === id)?.display_name ?? "Critic");
            return (
              <MonthRoster
                heading={teamId === currentUserId ? "Your team" : nameOf(teamId)}
                months={SEASON_MONTHS}
                totalRounds={draft.rounds}
                picks={picks
                  .filter((pk) => pk.critic_id === teamId)
                  .map((pk) => {
                    const t = parseTalentKey(pk.movie.id);
                    return { id: pk.id, title: pk.movie.title, poster_url: pk.movie.poster_url, release_date: pk.movie.release_date, round: pk.round, pick: pk.pick_number, role: t?.role, note: t ? pk.movie.studio ?? undefined : undefined };
                  })}
                talentSlots={talentSlots}
                teamPicker={
                  <select value={teamId} onChange={(e) => setRosterOf(e.target.value)} className="rounded-md border bg-background px-2 py-1.5 text-sm">
                    {draft.draft_order.map((id) => (
                      <option key={id} value={id}>{nameOf(id)}</option>
                    ))}
                  </select>
                }
              />
            );
          })()}

          {view === "board" && <MonthLegend months={SEASON_MONTHS} />}
          {view === "board" && (
            <DraftBoardGrid
              draft={draft}
              picks={picks}
              participants={participants}
              currentPickIndex={currentPickIndex}
              currentUserId={currentUserId}
              variant="poster"
              onOpenMovie={setOpenMovieId}
            />
          )}

          {view === "list" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
              <DraftPlayerList
                movies={availableSorted}
                rankById={rankById}
                isMyTurn={isMyTurn && draft.status === "active"}
                disabled={submitting}
                queuedIds={queue}
                onToggleQueue={handleToggleQueue}
                onOpenMovie={handleOpenMovie}
                onDraft={handleSelectMovie}
              />
              <div className="flex flex-col gap-4">
                <DraftOrderPanel
                  draft={draft}
                  participants={participants}
                  currentPickIndex={currentPickIndex}
                  currentCriticId={currentCriticId}
                  currentUserId={currentUserId}
                />
                <MyDraftRoster picks={picks} currentUserId={currentUserId} draft={draft} />
              </div>
            </div>
          )}

          {view === "split" && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(320px,380px)_280px] gap-4">

          {/* ── Column 1: Draft Board Grid ─────────────────────────── */}
          <div className="flex flex-col gap-4 min-w-0">
            <DraftBoardGrid
              draft={draft}
              picks={picks}
              participants={participants}
              currentPickIndex={currentPickIndex}
              currentUserId={currentUserId}
              onOpenMovie={setOpenMovieId}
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
              onOpenMovie={handleOpenMovie}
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
          )}
          </div>
        </>
      )}

      {/* ── Movie scouting card ─────────────────────────────────────── */}
      <DraftMovieDetailDialog
        movie={openMovie}
        onClose={() => setOpenMovieId(null)}
        poolRank={openMovie ? rankById.get(openMovie.id) ?? null : null}
        isDrafted={openMovie ? draftedIds.includes(openMovie.id) : false}
        isQueued={openMovie ? queue.has(openMovie.id) : false}
        canDraft={isMyTurn && draft.status === "active" && !submitting}
        onToggleQueue={handleToggleQueue}
        onDraft={handleSelectMovie}
        loadInfo={loadMovieInfo}
      />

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
