"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MiniPoster } from "@/components/gameplay/MiniPoster";
import { gradeDraft, type GradedPick } from "@/utils/draft-grades";
import { cn } from "@/lib/utils";
import { MonthLegend } from "@/components/draft/MonthRoster";
import { TeamSlots } from "@/components/draft/TeamSlots";
import { monthColor } from "@/utils/month-colors";
import { DraftRoom } from "@/components/draft/DraftRoom";
import { getDraftMovieInfo } from "@/app/(app)/guilds/[guildId]/draft/actions";
import type { DraftBoardState, DraftPickWithMovie } from "@/types";
import type { MovieWithStats } from "@/types/movie";

export interface MockMovie {
  id: string;
  /** Movies, plus actors and directors (projected from their movies with the game's talent shares). */
  kind: "movie" | "actor" | "director";
  title: string;
  poster_url: string | null;
  release_date: string;
  points: number;
  /** Release month for movies; 0 for actors and directors. */
  month: number;
  /** For talent: their movies in the pool and billing. */
  note?: string;
  /** What it really scored (seasons that already happened). Hidden until the draft is graded. */
  actual?: number | null;
  genres?: string[];
  /** For talent: their movies, for the scouting card. */
  talentMovies?: Array<{ movie_id: string; title: string; release_date: string | null; billing: number }>;
}

/** Seconds on the clock for your pick, like a real draft. */
const PICK_SECONDS = 90;
/** How long each bot pick takes to land on the board. */
const BOT_MS = 650;

/** A mock pool entry in the shape the real draft room lists. */
function toRoomMovie(m: MockMovie): MovieWithStats {
  const talent = m.kind !== "movie";
  return {
    id: m.id,
    title: m.title,
    release_year: m.release_date ? Number(m.release_date.slice(0, 4)) : null,
    release_date: m.release_date,
    tmdb_id: null,
    imdb_id: null,
    poster_url: m.poster_url,
    backdrop_url: null,
    trailer_url: null,
    overview: m.note ?? null,
    genres: talent ? [m.kind === "actor" ? "Actor" : "Director"] : (m.genres ?? []),
    runtime_minutes: null,
    popularity: m.points,
    studio: talent ? (m.talentMovies?.map((x) => x.title).join(", ") ?? m.note ?? null) : null,
    created_at: "",
    updated_at: "",
    stats: null,
    projected: m.points,
    ...(talent && m.talentMovies ? { talent: { role: m.kind, person_id: m.id.split(":")[1], name: m.title, movies: m.talentMovies } } : {}),
  } as unknown as MovieWithStats;
}

type Format = "snake" | "linear";
interface Settings {
  teams: number;
  slot: number;
  format: Format;
  /** Extra movie spots beyond one per month. */
  bench: number;
  actors: number;
  directors: number;
}
const DEFAULTS: Settings = { teams: 8, slot: 1, format: "snake", bench: 3, actors: 3, directors: 3 };
type Slots = { movie: number; actor: number; director: number };

type Kind = MockMovie["kind"];
const KIND_COLOR: Record<Kind, string> = { movie: "", actor: "#38bdf8", director: "#e879f9" };
export const pickColor = (m: MockMovie) => (m.kind === "movie" ? monthColor(m.month) : KIND_COLOR[m.kind]);
const pickTag = (m: MockMovie) => (m.kind === "movie" ? MONTHS[m.month] : m.kind === "actor" ? "Actor" : "Director");

function needsFor(team: number, picks: Pick[], slots: Slots): Record<Kind, number> {
  const mine = picks.filter((p) => p.team === team);
  return {
    movie: slots.movie - mine.filter((p) => p.movie.kind === "movie").length,
    actor: slots.actor - mine.filter((p) => p.movie.kind === "actor").length,
    director: slots.director - mine.filter((p) => p.movie.kind === "director").length,
  };
}

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Which team picks at overall pick i (0-based): snake reverses every other round, linear never does. */
function teamFor(i: number, teams: number, format: Format = "snake") {
  const round = Math.floor(i / teams);
  const k = i % teams;
  return format === "linear" || round % 2 === 0 ? k : teams - 1 - k;
}

type Pick = { team: number; movie: MockMovie; round: number; pick: number };

/**
 * Bots fill what they still need: they pick a kind (movie, actor or director) in proportion to their open
 * spots, then take a top projection of that kind with a little noise so drafts differ.
 */
function runBots(list: Pick[], pool: MockMovie[], teams: number, format: Format, me: number, total: number, slots: Slots): Pick[] {
  const out = [...list];
  const used = new Set(out.map((p) => p.movie.id));
  while (out.length < total && teamFor(out.length, teams, format) !== me) {
    const team = teamFor(out.length, teams, format);
    const needs = needsFor(team, out, slots);
    const open = (Object.keys(needs) as Kind[]).filter((k) => needs[k] > 0 && pool.some((m) => m.kind === k && !used.has(m.id)));
    if (!open.length) break;
    let roll = Math.random() * open.reduce((n, k) => n + needs[k], 0);
    const kind = open.find((k) => (roll -= needs[k]) < 0) ?? open[0];
    const options = pool.filter((m) => m.kind === kind && !used.has(m.id)).sort((a, b) => b.points - a.points).slice(0, 6);
    const choice = options[Math.min(options.length - 1, Math.floor(Math.random() ** 2 * options.length))];
    used.add(choice.id);
    out.push({ team, movie: choice, round: Math.floor(out.length / teams) + 1, pick: out.length + 1 });
  }
  return out;
}

/** Practice draft against bots, entirely in the browser. Nothing is saved. */
export function MockDraft({ pool, months, storageKey, hindsight = false, season }: { pool: MockMovie[]; months: number[]; storageKey: string; hindsight?: boolean; season: number }) {
  const hasTalent = pool.some((m) => m.kind !== "movie");
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const { teams, slot, format } = settings;
  const slots: Slots = {
    movie: months.length + settings.bench,
    actor: hasTalent ? settings.actors : 0,
    director: hasTalent ? settings.directors : 0,
  };
  const rounds = slots.movie + slots.actor + slots.director;
  const talentOn = slots.actor + slots.director > 0;
  const [notice, setNotice] = useState<string | null>(null);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [tab, setTab] = useState<"players" | "team" | "board">("players");
  const [viewTeam, setViewTeam] = useState<number | null>(null);
  /** How many picks are on the board so far (bot picks land one at a time). */
  const [shown, setShown] = useState(0);
  /** A fresh id per mock draft, so the intro reel and your queue start over each time. */
  const [runId, setRunId] = useState(0);
  const set = (patch: Partial<Settings>) => setSettings((x) => ({ ...x, ...patch }));

  // Your mock draft stays on this device if you leave mid-draft.
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const d = JSON.parse(raw) as { settings: Settings; picks: Pick[] | null };
      const ids = new Set(pool.map((m) => m.id));
      if (d.picks && !d.picks.every((p) => ids.has(p.movie.id))) return;
      /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from this device's storage */
      if (d.settings) setSettings({ ...DEFAULTS, ...d.settings });
      setPicks(d.picks);
      setShown(d.picks?.length ?? 0);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      /* storage blocked */
    }
  }, [storageKey, pool]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ settings, picks }));
    } catch {
      /* storage blocked */
    }
  }, [storageKey, settings, picks]);

  const taken = useMemo(() => new Set((picks ?? []).map((p) => p.movie.id)), [picks]);
  const available = pool.filter((m) => !taken.has(m.id) && (m.kind === "movie" || slots[m.kind] > 0));
  const total = teams * rounds;
  // Done when every pick is in, or when whoever is up has nothing left they can take (small pools).
  const done =
    !!picks &&
    (picks.length >= Math.min(total, pool.length) ||
      (() => {
        const n = needsFor(teamFor(picks.length, teams, format), picks, slots);
        return !available.some((m) => n[m.kind] > 0);
      })());
  const me = slot - 1;

  const start = () => {
    setShown(0);
    setRunId(Date.now());
    setPicks(runBots([], pool, teams, format, me, total, slots));
  };
  /** Your pick: returns why it can't be made, if it can't. */
  const pick = (m: MockMovie): string | null => {
    if (!picks || done || teamFor(picks.length, teams, format) !== me) return "It isn't your pick yet.";
    const needs = needsFor(me, picks, slots);
    if (needs[m.kind] <= 0) {
      return m.kind === "movie"
        ? "Your movie spots are full. Pick an actor or director."
        : slots[m.kind] === 0
          ? `This draft has no ${m.kind}s. Turn them on in the settings next time.`
          : `You've drafted all your ${m.kind}s.`;
    }
    setNotice(null);
    setShown(picks.length + 1);
    setPicks(runBots([...picks, { team: me, movie: m, round: Math.floor(picks.length / teams) + 1, pick: picks.length + 1 }], pool, teams, format, me, total, slots));
    return null;
  };

  // Bot picks land on the board one at a time, like a live draft.
  useEffect(() => {
    if (!picks || shown >= picks.length) return;
    const id = setTimeout(() => setShown((n) => Math.min(n + 1, picks.length)), BOT_MS);
    return () => clearTimeout(id);
  }, [picks, shown]);
  const caughtUp = !!picks && shown >= picks.length;
  const myTurn = caughtUp && !done && !!picks && teamFor(picks.length, teams, format) === me;
  // Your clock runs out: take the best projection you still have room for (a queued pick goes first).
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });
  useEffect(() => {
    if (!myTurn || !picks) return;
    const id = setTimeout(() => {
      const needs = needsFor(me, picks, slots);
      const best = available.filter((m) => needs[m.kind] > 0).sort((a, b) => b.points - a.points)[0];
      if (best) pickRef.current(best);
    }, (PICK_SECONDS + 0.5) * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, picks?.length]);

  if (!picks) {
    const field = "mt-1 block w-full rounded-md border bg-background px-3 py-2 text-sm";
    return (
      <div className="space-y-5 rounded-2xl border p-5">
        <div>
          <h2 className="text-lg font-bold">Draft settings</h2>
          <p className="text-sm text-muted-foreground">Set it up like your guild, or try something new.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-medium">
            Teams
            <select value={teams} onChange={(e) => set({ teams: Number(e.target.value), slot: 1 })} className={field}>
              {[4, 6, 8, 10, 12].map((n) => (
                <option key={n} value={n}>{n === 8 ? "8 (recommended)" : n}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Your pick
            <select value={slot} onChange={(e) => set({ slot: Number(e.target.value) })} className={field}>
              {Array.from({ length: teams }, (_, i) => (
                <option key={i} value={i + 1}>#{i + 1}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Draft order
            <select value={format} onChange={(e) => set({ format: e.target.value as Format })} className={field}>
              <option value="snake">Snake (order flips each round) · recommended</option>
              <option value="linear">Linear (same order every round)</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            Backlot reserves
            <select value={settings.bench} onChange={(e) => set({ bench: Number(e.target.value) })} className={field}>
              {Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{i === 3 ? "3 (recommended)" : i}</option>)}
            </select>
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Bench movies. They don't score unless you move them into your starting lineup.</span>
          </label>
          {hasTalent && (
            <>
              <label className="text-sm font-medium">
                Actors
                <select value={settings.actors} onChange={(e) => set({ actors: Number(e.target.value) })} className={field}>
                  <option value={0}>Off</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 3 ? "3 (recommended)" : n}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">
                Directors
                <select value={settings.directors} onChange={(e) => set({ directors: Number(e.target.value) })} className={field}>
                  <option value={0}>Off</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 3 ? "3 (recommended)" : n}</option>)}
                </select>
              </label>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={start}>Start mock draft</Button>
          <p className="text-xs text-muted-foreground">
            {rounds} rounds: {slots.movie} movies{slots.actor ? `, ${slots.actor} actors` : ""}{slots.director ? `, ${slots.director} directors` : ""}. Bots draft by projection.
            {hindsight ? " Graded on what really scored." : ""} Nothing is saved.
          </p>
        </div>
      </div>
    );
  }

  const mine = picks.filter((p) => p.team === me);
  const teamName = (t: number) => (t === me ? "You" : `Bot ${t < me ? t + 1 : t}`);
  const shownTeam = viewTeam ?? me;
  const rosterOf = (t: number) =>
    picks.filter((p) => p.team === t).map((p) => ({ id: p.movie.id, title: p.movie.title, poster_url: p.movie.poster_url, release_date: p.movie.release_date, round: p.round, pick: p.pick, points: p.movie.points, role: p.movie.kind === "movie" ? undefined : p.movie.kind, note: p.movie.note }));
  const tabs = (
    <nav className="fp-tabbar" role="tablist" aria-label="Mock draft">
      {[
        { id: "players" as const, label: done ? "Results" : "Available" },
        { id: "team" as const, label: "Teams" },
        { id: "board" as const, label: "Board" },
      ].map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={tab === t.id}
          aria-current={tab === t.id ? "page" : undefined}
          onClick={() => setTab(t.id)}
          className="fp-tab text-base"
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
  const teamView = (
    <TeamSlots
      picks={rosterOf(shownTeam)}
      months={months}
      totalRounds={rounds}
      talentSlots={talentOn ? { actor: slots.actor, director: slots.director } : undefined}
      heading={shownTeam === me ? "Your team" : teamName(shownTeam)}
      teamPicker={
        <select value={shownTeam} onChange={(e) => setViewTeam(Number(e.target.value))} className="rounded-md border bg-background px-2 py-1.5 text-sm">
          {Array.from({ length: teams }, (_, t) => (
            <option key={t} value={t}>{teamName(t)}</option>
          ))}
        </select>
      }
    />
  );
  const boardView = (
    <MockBoard picks={picks} teams={teams} format={format} rounds={rounds} me={me} teamName={teamName} months={months} onPickTeam={(t) => { setViewTeam(t); setTab("team"); }} />
  );

  if (done && caughtUp) {
    // Seasons that already happened are graded on what really scored; upcoming ones on projections.
    const scored = (m: MockMovie) => (hindsight ? m.actual ?? m.points : m.points);
    const graded = gradeDraft(
      Array.from({ length: teams }, (_, t) => ({
        critic_id: String(t),
        picks: picks.filter((p) => p.team === t).map((p): GradedPick => ({ round: p.round, pick: p.pick, key: p.movie.id, title: p.movie.title, proj: scored(p.movie), month: p.movie.month || null })),
      })),
      months
    );
    const g = graded[me];
    const standings = [...graded].sort((a, b) => b.total - a.total);
    const rank = standings.findIndex((x) => x.critic_id === String(me)) + 1;
    const projected = mine.reduce((n, p) => n + p.movie.points, 0);
    const delta = (p: Pick) => scored(p.movie) - p.movie.points;
    const steal = hindsight ? [...mine].sort((a, b) => delta(b) - delta(a))[0] : null;
    const bust = hindsight ? [...mine].sort((a, b) => delta(a) - delta(b))[0] : null;
    if (tab === "team") return <div className="space-y-4">{tabs}{teamView}</div>;
    if (tab === "board") return <div className="space-y-4">{tabs}{boardView}</div>;
    return (
      <div className="space-y-4">
        {tabs}
        <div className="rounded-2xl border p-5 text-center">
          <p className="text-sm text-muted-foreground">{hindsight ? "Your grade, based on what really happened" : "Your projected grade"}</p>
          <p className="text-6xl font-black text-primary">{g.grade}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {hindsight ? (
              <>
                <span className="font-semibold text-foreground">{g.total.toFixed(1)} FlicksPoints scored</span> (projected {projected.toFixed(1)})
              </>
            ) : (
              `${g.total.toFixed(1)} projected points`
            )}{" "}
            · #{rank} of {teams}
            {g.emptyMonths.length ? ` · no movie in ${g.emptyMonths.map((m) => MONTHS[m]).join(", ")}` : ""}
          </p>
          {hindsight && steal && bust && (
            <div className="mx-auto mt-3 grid max-w-xl gap-2 text-left text-sm sm:grid-cols-2">
              {delta(steal) > 0 && (
                <p className="rounded-lg bg-emerald-500/10 px-3 py-2"><span className="font-semibold text-emerald-400">Best steal:</span> {steal.movie.title} (+{delta(steal).toFixed(1)} vs. projection)</p>
              )}
              {delta(bust) < 0 && (
                <p className="rounded-lg bg-rose-500/10 px-3 py-2"><span className="font-semibold text-rose-300">Biggest bust:</span> {bust.movie.title} ({delta(bust).toFixed(1)} vs. projection)</p>
              )}
            </div>
          )}
          <Button className="mt-4" variant="outline" onClick={() => setPicks(null)}>Draft again</Button>
        </div>
        <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
          <div className="overflow-hidden rounded-xl border">
            <div className="flex justify-between border-b px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Your picks</span>
              <span>{hindsight ? "Projected → scored" : "Projected"}</span>
            </div>
            <ul className="divide-y divide-white/5">
              {mine.map((p) => {
                const d = delta(p);
                return (
                  <li key={p.movie.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <span className="w-8 text-xs text-muted-foreground">R{p.round}</span>
                    <MiniPoster src={p.movie.poster_url} title={p.movie.title} className="h-9 w-6" />
                    <span className="min-w-0 flex-1 truncate">{p.movie.title}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{p.movie.points.toFixed(1)}</span>
                    {hindsight && (
                      <>
                        <span className="text-xs text-muted-foreground">→</span>
                        <span className={cn("w-12 text-right text-sm font-bold tabular-nums", d >= 0 ? "text-emerald-400" : "text-rose-300")}>{scored(p.movie).toFixed(1)}</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="overflow-hidden rounded-xl border">
            <p className="border-b px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Final standings</p>
            <ol className="divide-y divide-white/5 text-sm">
              {standings.map((t, i) => (
                <li key={t.critic_id} className={cn("flex items-center gap-2 px-3 py-1.5", t.critic_id === String(me) && "bg-primary/10 font-semibold")}>
                  <span className="w-5 text-xs text-muted-foreground">{i + 1}</span>
                  <span className="flex-1">{teamName(Number(t.critic_id))}</span>
                  <span className="text-xs text-muted-foreground">{t.grade}</span>
                  <span className="w-14 text-right tabular-nums">{t.total.toFixed(1)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    );
  }

  // The live room: the same draft room as a guild or practice-season draft, with bots on the other clocks.
  const teamIds = Array.from({ length: teams }, (_, t) => `mock-${t}`);
  const participants = teamIds.map((id, t) => ({ id, display_name: teamName(t), avatar_url: null }));
  const visible = picks.slice(0, shown);
  const draftId = `${storageKey}-${runId}`;
  const roomPicks = visible.map((p) => ({
    id: `${draftId}-${p.pick}`,
    draft_id: draftId,
    round: p.round,
    pick_number: p.pick,
    critic_id: teamIds[p.team],
    movie_id: p.movie.kind === "movie" ? p.movie.id : null,
    person_id: p.movie.kind === "movie" ? null : p.movie.id.split(":")[1],
    talent_role: p.movie.kind === "movie" ? null : p.movie.kind,
    picked_at: "",
    movie: toRoomMovie(p.movie),
    critic: participants[p.team],
  })) as unknown as DraftPickWithMovie[];
  const myNeeds = needsFor(me, picks, slots);
  const takenNow = new Set(visible.map((p) => p.movie.id));
  const roomPool = pool.filter((m) => !takenNow.has(m.id) && slots[m.kind] > 0 && myNeeds[m.kind] > 0).map(toRoomMovie);
  const onClock = teamFor(visible.length, teams, format);
  const state: DraftBoardState = {
    draft: {
      id: draftId,
      guild_id: "mock",
      season_year: season,
      format,
      status: "active",
      scheduled_at: null,
      started_at: null,
      completed_at: null,
      draft_order: teamIds,
      rounds,
      time_per_pick_seconds: PICK_SECONDS,
      draftable_type: "movie",
      created_at: "",
    } as unknown as DraftBoardState["draft"],
    picks: roomPicks,
    currentPickIndex: visible.length,
    currentCriticId: teamIds[onClock],
    timeRemainingSeconds: myTurn ? PICK_SECONDS : Math.ceil(BOT_MS / 1000),
    availableMovies: roomPool,
    isMyTurn: myTurn,
    participants,
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Practice draft against bots. Nothing is saved.</span>
        <button onClick={() => setPicks(null)} className="font-medium text-primary hover:underline">Restart with new settings</button>
      </div>
      {notice && <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{notice}</p>}
      <DraftRoom
        state={state}
        currentUserId={teamIds[me]}
        guildName={`Mock draft · ${season}`}
        guildId="mock"
        onPick={async (id) => {
          const m = pool.find((x) => x.id === id);
          const err = m ? pick(m) : "That pick isn't in this draft.";
          return err ? { error: err } : {};
        }}
        loadMovieInfo={getDraftMovieInfo}
        talentSlots={talentOn ? { actor: slots.actor, director: slots.director } : undefined}
        benchSize={settings.bench}
        asOf={hindsight ? `${season}-04-01` : undefined}
      />
    </div>
  );
}

/** The whole draft as a table: rounds down the side, teams across the top, cells colored by release month. */
function MockBoard({ picks, teams, format, rounds, me, teamName, months, onPickTeam }: { picks: Pick[]; teams: number; format: Format; rounds: number; me: number; teamName: (t: number) => string; months: number[]; onPickTeam: (t: number) => void }) {
  const at = new Map(picks.map((p) => [p.pick - 1, p]));
  const next = picks.length;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <MonthLegend months={months} />
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><span className="size-2.5 rounded-sm" style={{ background: KIND_COLOR.actor }} />Actor</span>
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><span className="size-2.5 rounded-sm" style={{ background: KIND_COLOR.director }} />Director</span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-10 bg-background px-2 py-2 text-left text-muted-foreground">Rd</th>
              {Array.from({ length: teams }, (_, t) => (
                <th key={t} className="min-w-28 px-1.5 py-2 text-left">
                  <button onClick={() => onPickTeam(t)} className={cn("font-semibold hover:underline", t === me ? "text-primary" : "text-foreground")}>{teamName(t)}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rounds }, (_, r) => (
              <tr key={r} className="border-t border-white/5">
                <td className="sticky left-0 z-10 bg-background px-2 py-1 font-bold text-muted-foreground">{r + 1}</td>
                {Array.from({ length: teams }, (_, t) => {
                  const idx = r * teams + (format === "linear" || r % 2 === 0 ? t : teams - 1 - t);
                  const p = at.get(idx);
                  return (
                    <td key={t} className="p-1">
                      {p ? (
                        <div className={cn("rounded-md border-l-4 px-2 py-1.5", t === me && "ring-1 ring-primary/60")} style={{ borderColor: pickColor(p.movie), background: `${pickColor(p.movie)}1f` }}>
                          <p className="truncate font-semibold text-foreground">{p.movie.title}</p>
                          <p className="text-[10px] tabular-nums text-muted-foreground">{pickTag(p.movie)} · #{idx + 1}</p>
                        </div>
                      ) : (
                        <div className={cn("rounded-md border border-dashed px-2 py-1.5 text-[10px]", idx === next ? "border-primary text-primary" : "border-white/10 text-white/30")}>
                          {idx === next ? "On the clock" : `#${idx + 1}`}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
