"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { AlertCircle, X } from "lucide-react";
import { DraftStatusBar }         from "./DraftStatusBar";
import { DraftBoardGrid }          from "./DraftBoardGrid";
import { DraftHistoryFeed }        from "./DraftHistoryFeed";
import { DraftOrderPanel }         from "./DraftOrderPanel";
import { PickConfirmationDialog }  from "./PickConfirmationDialog";
import { DraftMovieDetailDialog }  from "./DraftMovieDetailDialog";
import { DraftPlayerList }         from "./DraftPlayerList";
import { DraftCompleteScreen }     from "./DraftCompleteScreen";
import { MonthLegend, type RosterPick } from "./MonthRoster";
import { TeamSlots } from "./TeamSlots";
import { seasonMonths } from "@/utils/season";
import { MONTH_SHORT, releaseMonth } from "@/utils/month-colors";
import { parseTalentKey } from "@/utils/talent";
import { useDraftQueue }           from "@/hooks/useDraftQueue";
import type { DraftBoardState, DraftPickWithMovie } from "@/types";
import type { DraftMovieInfo, MovieWithStats } from "@/types/movie";
import { MobileDraft } from "@/components/draft/MobileDraft";
import { FilmLeader } from "@/components/draft/FilmLeader";
import { DraftMusic } from "@/components/draft/DraftMusic";

/** The room is four things: who's left, your queue, your team, and the board. */
type DraftView = "available" | "queue" | "team" | "board";
const SEASON_MONTHS = seasonMonths().map((m) => m.month);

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
  /** Bench spots per team (the rest of the movie picks are one starter per month). */
  benchSize?: number;
  /** Practice season date for movie links. */
  asOf?: string;
}

export function DraftRoom({ state, currentUserId, guildName, guildId, onPick, loadMovieInfo, talentSlots, benchSize = 3, asOf }: DraftRoomProps) {
  const {
    draft,
    picks: serverPicks,
    currentPickIndex,
    currentCriticId,
    timeRemainingSeconds,
    availableMovies,
    isMyTurn: serverMyTurn,
    participants,
  } = state;

  // ── Local state ──────────────────────────────────────────────────────────
  const [selectedMovie, setSelectedMovie]   = useState<MovieWithStats | null>(null);
  const [confirmOpen,   setConfirmOpen]     = useState(false);
  const [submitting,    setSubmitting]      = useState(false);
  const [pickError,     setPickError]       = useState<string | null>(null);
  /** Your pick, shown as taken the moment you confirm (before the server answers). */
  const [pending,       setPending]         = useState<string | null>(null);
  /**
   * Picks you just made, shown on the board and your roster right away. Each one stays until the
   * server's board includes it, so the movie never flickers back into the list while it catches up.
   */
  const [optimistic,    setOptimistic]      = useState<DraftPickWithMovie[]>([]);
  const picks = useMemo(() => {
    const have = new Set(serverPicks.map((p) => p.movie?.id ?? p.movie_id));
    return [...serverPicks, ...optimistic.filter((o) => !have.has(o.movie.id))];
  }, [serverPicks, optimistic]);
  // Once you've picked, it's no longer your turn, even before the server's board arrives.
  const isMyTurn = serverMyTurn && !optimistic.some((o) => o.pick_number > currentPickIndex && !serverPicks.some((p) => (p.movie?.id ?? p.movie_id) === o.movie.id));
  // Queue is saved per draft + user, so it survives page reloads.
  const { queue, toggle: handleToggleQueue, remove: removeFromQueue } = useDraftQueue({
    draftId: draft.id,
    userId: currentUserId,
    isDraftOver: draft.status === "completed" || draft.status === "cancelled",
  });

  const [view, setView]                     = useState<DraftView>("available");
  const [openMovieId, setOpenMovieId]       = useState<string | null>(null);
  const [rosterOf, setRosterOf]             = useState<string | null>(null);
  // Auto-redirect only if the draft finishes while this person is watching.
  const [startedActive] = useState(draft.status === "active");
  const [showBoardAfterFinish, setShowBoardAfterFinish] = useState(false);

  // ── Derived data ─────────────────────────────────────────────────────────
  const draftedIds = picks.map((p) => p.movie?.id ?? p.movie_id ?? "");

  // Projection rank among what's still available (1 = most projected FlicksPoints left).
  const { availableSorted, rankById } = useMemo(() => {
    const drafted = new Set(picks.map((p) => p.movie?.id ?? p.movie_id ?? ""));
    if (pending) drafted.add(pending);
    const sorted = availableMovies
      .filter((m) => !drafted.has(m.id))
      .sort((a, b) => (b.projected ?? 0) - (a.projected ?? 0) || (b.popularity ?? 0) - (a.popularity ?? 0));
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

  // Starter months: one per month still to play when the draft was set (the latest season months).
  const starterMonths = useMemo(() => {
    const n = draft.rounds - (talentSlots?.actor ?? 0) - (talentSlots?.director ?? 0) - benchSize;
    return n > 0 && n <= SEASON_MONTHS.length ? SEASON_MONTHS.slice(-n) : SEASON_MONTHS;
  }, [draft.rounds, talentSlots, benchSize]);

  // A team's picks in the shape the roster views use.
  const rosterOf_ = useCallback(
    (teamId: string): RosterPick[] =>
      picks
        .filter((pk) => pk.critic_id === teamId)
        .map((pk) => {
          const t = parseTalentKey(pk.movie.id);
          return { id: pk.movie.id, title: pk.movie.title, poster_url: pk.movie.poster_url, release_date: pk.movie.release_date, round: pk.round, pick: pk.pick_number, role: t?.role, note: t ? pk.movie.studio ?? undefined : undefined };
        }),
    [picks],
  );
  // Starter months you still need: the list highlights movies that fill them.
  const myOpenMonths = useMemo(() => {
    const covered = new Set(rosterOf_(currentUserId).filter((p) => !p.role).map((p) => releaseMonth(p.release_date)));
    return starterMonths.filter((m) => !covered.has(m));
  }, [rosterOf_, currentUserId, starterMonths]);

  // Where a pick would go on your team: an actor/director spot, the starter for an open month, or the bench.
  const landingFor = useCallback((m: { id: string; release_date: string | null }) => {
    const t = parseTalentKey(m.id);
    if (t) return `${t.role === "actor" ? "actor" : "director"} spot`;
    const mo = releaseMonth(m.release_date);
    return mo && myOpenMonths.includes(mo) ? `${MONTH_SHORT[mo]} starter` : "backlot reserves (bench, doesn't score)";
  }, [myOpenMonths]);

  // A short confirmation after your pick: what you took and where it landed.
  const [justPicked, setJustPicked] = useState<string | null>(null);
  useEffect(() => {
    if (!justPicked) return;
    const t = setTimeout(() => setJustPicked(null), 4000);
    return () => clearTimeout(t);
  }, [justPicked]);

  // Your turn while you're in another tab: say so in the tab title.
  useEffect(() => {
    if (!(isMyTurn && draft.status === "active")) return;
    const base = document.title;
    let flip = false;
    const iv = setInterval(() => {
      if (document.visibilityState === "visible") {
        document.title = base;
        return;
      }
      flip = !flip;
      document.title = flip ? "⏰ Your pick!" : base;
    }, 1000);
    return () => {
      clearInterval(iv);
      document.title = base;
    };
  }, [isMyTurn, draft.status]);

  const queuedList = useMemo(() => [...queue].map((id) => availableSorted.find((m) => m.id === id)).filter((m): m is MovieWithStats => !!m), [queue, availableSorted]);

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

  // A new version of the app went live while this page was open: its buttons point at server code
  // that's gone. Say so in plain words and reload, so the next tap works.
  const staleBuild = (msg: string) => /server action|not found on the server|failed to find server action/i.test(msg);
  const reloadForUpdate = () => {
    setPickError("FlicksPicks just updated. Reloading so you can make your pick…");
    setTimeout(() => window.location.reload(), 900);
  };

  const handleConfirmPick = useCallback(async () => {
    if (!selectedMovie || !isMyTurn || submitting) return;
    const id = selectedMovie.id;
    setSubmitting(true);
    setPickError(null);
    // Close right away and show it on your team; put it back if the server says no.
    setPending(id);
    setConfirmOpen(false);
    setSelectedMovie(null);
    const me = participants.find((p) => p.id === currentUserId);
    const order = draft.draft_order.length || 1;
    const guess: DraftPickWithMovie = {
      id: `optimistic-${id}`,
      draft_id: draft.id,
      round: Math.floor(currentPickIndex / order) + 1,
      pick_number: currentPickIndex + 1,
      critic_id: currentUserId,
      movie_id: id,
      picked_at: new Date().toISOString(),
      movie: selectedMovie as DraftPickWithMovie["movie"],
      critic: { id: currentUserId, display_name: me?.display_name ?? "You", avatar_url: me?.avatar_url ?? null },
    };
    setOptimistic((o) => [...o, guess]);
    try {
      const result = await onPick(id);
      if (result?.error) {
        setOptimistic((o) => o.filter((x) => x.movie.id !== id));
        if (staleBuild(result.error)) return reloadForUpdate();
        setPickError(result.error);
        return;
      }
      removeFromQueue(id);
      setJustPicked(`Drafted ${selectedMovie.title} → ${landingFor(selectedMovie)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setOptimistic((o) => o.filter((x) => x.movie.id !== id));
      if (staleBuild(msg)) return reloadForUpdate();
      setPickError(msg || "That pick didn't go through. Try again.");
    } finally {
      setPending(null);
      setSubmitting(false);
    }
  }, [selectedMovie, isMyTurn, submitting, onPick, removeFromQueue, landingFor, currentPickIndex, currentUserId, draft.draft_order.length, draft.id, participants]);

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
      {/* Cinematic music under the draft (off until you turn it on) */}
      {draft.status === "active" && <DraftMusic />}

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

      {justPicked && (
        <div role="status" className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full border border-primary/50 bg-[#1c140b] px-5 py-2.5 text-sm font-semibold text-[#f7f3ea] shadow-[0_0_24px_rgba(255,51,71,0.3)]">
          {justPicked}
        </div>
      )}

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
            months={starterMonths}
            rounds={draft.rounds}
            onClockName={draft.status === "active" && currentCriticId && currentCriticId !== currentUserId ? participants.find((x) => x.id === currentCriticId)?.display_name ?? null : null}
            clock={draft.status === "active" ? { key: currentPickIndex, seconds: timeRemainingSeconds, round: Math.floor(currentPickIndex / Math.max(1, draft.draft_order.length)) + 1 } : null}
            board={
              <DraftBoardGrid draft={draft} picks={picks} participants={participants} currentPickIndex={currentPickIndex} currentUserId={currentUserId} variant="poster" onOpenMovie={setOpenMovieId} />
            }
            order={<DraftOrderPanel draft={draft} participants={participants} currentPickIndex={currentPickIndex} currentCriticId={currentCriticId} currentUserId={currentUserId} />}
            team={<TeamSlots heading="Your team" picks={rosterOf_(currentUserId)} months={starterMonths} totalRounds={draft.rounds} talentSlots={talentSlots} onOpen={setOpenMovieId} />}
          />

          {/* ── Larger screens: the same four tabs as phones, with room to spread out ── */}
          <div className="hidden flex-col gap-4 lg:flex">
            <nav className="fp-tabbar" role="tablist" aria-label="Draft room">
              {(
                [
                  ["available", "Available"],
                  ["queue", `Queue${queue.size ? ` · ${queue.size}` : ""}`],
                  ["team", "My team"],
                  ["board", "Board"],
                ] as Array<[DraftView, string]>
              ).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={view === id} aria-current={view === id ? "page" : undefined} onClick={() => setView(id)} className="fp-tab text-base">
                  {label}
                </button>
              ))}
            </nav>

            {(view === "available" || view === "queue") && (
              <div className="grid grid-cols-[1fr_300px] gap-5">
                <DraftPlayerList
                  key={view}
                  label={view === "queue" ? "Your queue" : "Available"}
                  emptyText={view === "queue" ? "Bookmark movies, actors or directors to line them up here. When your clock runs out, your top one is drafted for you." : "Nothing matches."}
                  movies={view === "queue" ? queuedList : availableSorted}
                  rankById={rankById}
                  isMyTurn={isMyTurn && draft.status === "active"}
                  disabled={submitting}
                  queuedIds={queue}
                  onToggleQueue={handleToggleQueue}
                  onOpenMovie={handleOpenMovie}
                  onDraft={handleSelectMovie}
                  openMonths={myOpenMonths}
                />
                {/* What you still need, always in view while you pick */}
                <aside className="flex flex-col gap-4">
                  <TeamSlots compact heading="Your team" picks={rosterOf_(currentUserId)} months={starterMonths} totalRounds={draft.rounds} talentSlots={talentSlots} onOpen={setOpenMovieId} />
                  <DraftOrderPanel draft={draft} participants={participants} currentPickIndex={currentPickIndex} currentCriticId={currentCriticId} currentUserId={currentUserId} />
                </aside>
              </div>
            )}

            {view === "team" && (() => {
              const teamId = rosterOf ?? currentUserId;
              const nameOf = (id: string) => (id === currentUserId ? "You" : participants.find((x) => x.id === id)?.display_name ?? "Critic");
              return (
                <TeamSlots
                  heading={teamId === currentUserId ? "Your team" : nameOf(teamId)}
                  picks={rosterOf_(teamId)}
                  months={starterMonths}
                  totalRounds={draft.rounds}
                  talentSlots={talentSlots}
                  onOpen={setOpenMovieId}
                  teamPicker={
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      See
                      <select value={teamId} onChange={(e) => setRosterOf(e.target.value)} className="rounded-full border border-white/15 bg-[#0c0608] px-3 py-1.5 text-sm text-foreground">
                        {draft.draft_order.map((id) => (
                          <option key={id} value={id}>{id === currentUserId ? "Your team" : nameOf(id)}</option>
                        ))}
                      </select>
                    </label>
                  }
                />
              );
            })()}

            {view === "board" && (
              <div className="flex flex-col gap-4">
                <MonthLegend months={SEASON_MONTHS} />
                <DraftBoardGrid draft={draft} picks={picks} participants={participants} currentPickIndex={currentPickIndex} currentUserId={currentUserId} onOpenMovie={setOpenMovieId} />
                <DraftHistoryFeed picks={picks} currentUserId={currentUserId} criticCount={draft.draft_order.length} />
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Movie scouting card ─────────────────────────────────────── */}
      <DraftMovieDetailDialog
        asOf={asOf}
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
        landing={selectedMovie ? landingFor(selectedMovie) : null}
        openMonths={myOpenMonths.map((m) => MONTH_SHORT[m])}
        onConfirm={handleConfirmPick}
        onCancel={handleCancelPick}
        isSubmitting={submitting}
        error={pickError}
      />
    </div>
  );
}
