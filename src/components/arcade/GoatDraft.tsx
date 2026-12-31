"use client";

import { easternDay } from "@/utils/streak";
import { recordGoatAction } from "@/app/actions/challenge";
import { ShareToLobby } from "@/components/arcade/ShareToLobby";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dices, Timer, Trophy, Users, Bot, CalendarDays, RotateCcw, Share2, Check, Film, Star, Clapperboard } from "lucide-react";
import type { AllTimeMovie } from "@/content/all-time-movies";
import {
  dailyLayout,
  randomLayout,
  slotsOf,
  slotOf,
  hintFor,
  MOVIE_BY_ID,
  POOL_KIND_LABEL,
  emptyRoster,
  bestSlot,
  goatScore,
  rosterTotal,
  playable,
  spinPool,
  setSpinMemory,
  bestOption,
  botPick,
  seededRandom,
  usableAs,
  pickValue,
  parsePersonKey,
  personScore,
  valueOf,
  type PickAs,
  type Pool,
  type Roster,
} from "@/utils/goat";
import { cn } from "@/lib/utils";
import { recordDailyPlay, readStreak } from "@/utils/streak";
import { DUEL_PICK_GRACE_MS, type GoatDuelState } from "@/utils/duel";

type Mode = "daily" | "versus" | "bot" | "online";

/** Live Arcade challenges (2 to 4 players): the draft lives on the server and every screen mirrors it. */
export interface GoatOnline {
  state: GoatDuelState;
  version: number;
  /** Your seat (0 = host). */
  seat: number;
  /** Everyone's names by seat (2 to 4 players). */
  names: string[];
  /** Server-synced clock. */
  now: () => number;
  onMove: (next: Pick<GoatDuelState, "rosters" | "turn" | "pool" | "rerolls" | "lastPick" | "usedPools" | "best">) => void;
}
const PICK_SECONDS = 25;
const TEAM_COLORS = ["bg-[oklch(0.82_0.16_80)]", "bg-[oklch(0.7_0.17_220)]", "bg-[oklch(0.74_0.17_150)]", "bg-[oklch(0.72_0.18_330)]"];

/** Daily spins come from today's seed plus the step, so a resumed draft gets the same spins as everyone else. */
// What you've been shown lately (practice games), so new games steer away from it.
const SEEN_KEY = "fp-goat-seen-v1";
type Seen = { pools: string[]; movies: string[] };
function readSeen(): Seen {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null") as Seen | null;
    return v && Array.isArray(v.pools) && Array.isArray(v.movies) ? v : { pools: [], movies: [] };
  } catch {
    return { pools: [], movies: [] };
  }
}
function rememberSpin(p: Pool) {
  const seen = readSeen();
  const next: Seen = {
    pools: [...seen.pools.filter((x) => x !== p.label), p.label].slice(-150),
    movies: [...seen.movies.filter((x) => !p.movieIds.includes(x)), ...p.movieIds].slice(-600),
  };
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked */
  }
  setSpinMemory(next);
}

function randFor(mode: Mode, tag: string): () => number {
  return mode === "daily" ? seededRandom(`flickspicks-goat-${todayKey()}-${tag}`) : Math.random;
}

interface SavedDraft {
  day: string;
  rosters: Roster[];
  turn: number;
  pool: Pool | null;
  rerolls: number[];
  lastPick: { team: number; id: string } | null;
  /** Per team: the best points each spin offered (for accuracy). */
  best?: number[][];
}

const saveKey = (m: Mode) => (m === "daily" ? `goat-state-daily-${todayKey()}` : `goat-state-${m}`);

function loadDraft(m: Mode): SavedDraft | null {
  try {
    const raw = localStorage.getItem(saveKey(m));
    const d = raw ? (JSON.parse(raw) as SavedDraft) : null;
    return d && (m !== "daily" || d.day === todayKey()) ? d : null;
  } catch {
    return null;
  }
}

/** The Daily's day: midnight Eastern for everyone. */
function todayKey(offsetDays = 0): string {
  return easternDay(offsetDays);
}

/** `practice` false: today's Daily Draft opens straight away. true: pick Versus or vs Bot. */
export function GoatDraft({ posters, online, practice = false }: { posters: Record<string, string>; online?: GoatOnline; practice?: boolean }) {
  const [mode, setMode] = useState<Mode | null>(online ? "online" : null);
  useEffect(() => {
    if (online) setSpinMemory(null); // both players must get the same spins
  }, [online]);
  const [rosters, setRosters] = useState<Roster[]>([emptyRoster(), emptyRoster()]);
  const [turn, setTurn] = useState(0);
  const [pool, setPool] = useState<Pool | null>(null);
  useEffect(() => {
    if (pool && mode && mode !== "daily" && mode !== "online") rememberSpin(pool);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool?.label, pool?.movieIds.join()]);
  const [timeLeft, setTimeLeft] = useState(PICK_SECONDS);
  const [rerolls, setRerolls] = useState(online?.state.rerolls ?? [1, 1]);
  const [lastPick, setLastPick] = useState<{ team: number; id: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [best, setBest] = useState<number[][]>([[], []]);
  // Pick clocks wait until you press Start (live matches have their own countdown).
  const [ready, setReady] = useState(!!online);

  // What's saved on this device (read after mount, so the server render matches).
  const [saved, setSaved] = useState<{ daily: "none" | "started" | "done"; versus: boolean; bot: boolean }>({ daily: "none", versus: false, bot: false });
  useEffect(() => {
    if (mode) return;
    const filled = (d: SavedDraft | null, teams: number) => (d ? d.rosters.slice(0, teams).flatMap((r) => Object.values(r)).filter(Boolean).length : 0);
    const total = (d: SavedDraft | null, teams: number) => teams * Object.keys(d?.rosters[0] ?? {}).length;
    const d = loadDraft("daily");
    const v = loadDraft("versus");
    const b = loadDraft("bot");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads this device's storage once the menu shows
    setSaved({
      daily: !d || filled(d, 1) === 0 ? "none" : filled(d, 1) >= total(d, 1) ? "done" : "started",
      versus: filled(v, 2) > 0 && filled(v, 2) < total(v, 2),
      bot: filled(b, 2) > 0 && filled(b, 2) < total(b, 2),
    });
  }, [mode]);

  const teams = mode === "daily" ? 1 : mode === "online" && online ? online.state.rosters.length : 2;
  // This game's slots come from the roster itself (today's Daily layout, or a random one).
  const slots = useMemo(() => slotsOf(rosters[0]), [rosters]);
  const [usedPools, setUsedPools] = useState<string[]>([]);

  // Live match: mirror the server's draft whenever it changes.
  const onlineVersion = online?.version;
  const onlineState = online?.state;
  useEffect(() => {
    if (!onlineState?.started) return;
    /* eslint-disable react-hooks/set-state-in-effect -- the server's copy is the source of truth */
    setRosters(onlineState.rosters);
    setTurn(onlineState.turn);
    setPool(onlineState.pool);
    setRerolls(onlineState.rerolls);
    setLastPick(onlineState.lastPick);
    setUsedPools(onlineState.usedPools);
    setBest(onlineState.best);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [onlineVersion, onlineState]);
  const taken = useMemo(() => new Set(rosters.flatMap((r) => Object.values(r).filter(Boolean) as string[])), [rosters]);
  const done = mode !== null && rosters.slice(0, teams).every((r) => Object.values(r).every(Boolean));
  const isBotTurn = mode === "bot" && turn === 1;
  // In a live match you can only pick on your own turn (and once the clock has started).
  const [liveNow, setLiveNow] = useState(0);
  const waitingOnline = mode === "online" && (turn !== online?.seat || liveNow < (online?.state.turnAt ?? 0));
  const options = pool && !done ? playable(pool, rosters[turn], taken).sort((a, b) => b.year - a.year) : [];

  const start = (m: Mode, fresh_ = false) => {
    // The Daily is the same for everyone; other games avoid what you've seen lately.
    setSpinMemory(m === "daily" || m === "online" ? null : readSeen());
    // Pick up a draft you left (today's Daily, or your last Versus / vs Bot game).
    const saved = fresh_ ? null : loadDraft(m);
    setMode(m);
    setCopied(false);
    setReady(false);
    if (saved) {
      setRosters(saved.rosters);
      setTurn(saved.turn);
      setPool(saved.pool);
      setRerolls(saved.rerolls);
      setLastPick(saved.lastPick);
      setBest(saved.best ?? [[], []]);
      setTimeLeft(PICK_SECONDS);
      return;
    }
    const layout = m === "daily" ? dailyLayout(todayKey()) : randomLayout(Math.random);
    const fresh = [emptyRoster(layout), emptyRoster(layout)];
    setRosters(fresh);
    setTurn(0);
    setRerolls([1, 1]);
    setLastPick(null);
    setBest([[], []]);
    const r = randFor(m, "p0");
    let first = spinPool(r, fresh[0], new Set());
    if (m === "daily") {
      // Never open on yesterday's first spin (Wordle-style: new for everyone, every day).
      const yesterday = spinPool(seededRandom(`flickspicks-goat-${todayKey(-1)}-p0`), emptyRoster(dailyLayout(todayKey(-1))), new Set());
      for (let i = 0; i < 5 && first.label === yesterday.label; i++) first = spinPool(r, fresh[0], new Set(), yesterday.label);
    }
    setPool(first);
    setUsedPools([first.label]);
    setTimeLeft(PICK_SECONDS);
  };

  // The Daily tab opens today's draft (or the one you left) without a menu.
  const opened = useRef(false);
  useEffect(() => {
    if (online || practice || opened.current) return;
    opened.current = true;
    start("daily");
  }, [online, practice]);

  // Save the draft on this device after every move, so leaving the page never loses it.
  useEffect(() => {
    if (!mode || mode === "online") return;
    try {
      const d: SavedDraft = { day: todayKey(), rosters, turn, pool, rerolls, lastPick, best };
      localStorage.setItem(saveKey(mode), JSON.stringify(d));
    } catch {
      /* storage blocked — fine */
    }
  }, [mode, rosters, turn, pool, rerolls, lastPick, best]);

  const pick = useCallback(
    (movie: AllTimeMovie, as: PickAs = "movie") => {
      const slot = as === "movie" ? bestSlot(movie, rosters[turn]) : as;
      if (!slot || rosters[turn][slot]) return;
      const value = pickValue(movie, as);
      const nextBest = pool ? best.map((list, i) => (i === turn ? [...list, bestOption(pool, rosters[turn], taken)] : list)) : best;
      setBest(nextBest);
      const next = rosters.map((r, i) => (i === turn ? { ...r, [slot]: value } : r));
      setRosters(next);
      setLastPick({ team: turn, id: value });
      const nextTurn = teams > 1 ? (turn + 1) % teams : 0;
      const nextTaken = new Set([...taken, value]);
      const allDone = next.slice(0, teams).every((r) => Object.values(r).every(Boolean));
      let nextPool: Pool | null = null;
      let nextUsed = usedPools;
      if (!allDone) {
        setTurn(nextTurn);
        const step = next.reduce((n, r) => n + Object.values(r).filter(Boolean).length, 0);
        nextPool = spinPool(randFor(mode ?? "versus", `p${step}`), next[nextTurn], nextTaken, usedPools);
        nextUsed = [...usedPools, nextPool.label];
        setPool(nextPool);
        setUsedPools(nextUsed);
        setTimeLeft(PICK_SECONDS);
      }
      if (mode === "online") {
        online?.onMove({ rosters: next, turn: allDone ? turn : nextTurn, pool: nextPool, rerolls, lastPick: { team: turn, id: value }, usedPools: nextUsed, best: nextBest });
      }
    },
    [rosters, turn, teams, taken, mode, usedPools, pool, best, rerolls, online],
  );

  // Pick clock. Runs out → random movie from the pool (like an auto-pick).
  useEffect(() => {
    if (!mode || mode === "online" || !ready || done || isBotTurn || !pool) return;
    const t = setTimeout(() => {
      if (timeLeft > 1) return setTimeLeft((s) => s - 1);
      const opts = playable(pool, rosters[turn], taken);
      if (opts.length) {
        const m = opts[Math.floor(Math.random() * opts.length)];
        pick(m, usableAs(m, rosters[turn], taken)[0]);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [mode, ready, done, isBotTurn, pool, timeLeft, rosters, turn, taken, pick]);

  // Live match clock (from the server's turn start). Out of time → auto-pick; if whoever is up has
  // gone quiet well past their clock, this screen auto-picks for them so the match keeps moving.
  const autoFired = useRef(-1);
  useEffect(() => {
    if (mode !== "online" || !online || done || !pool) return;
    const tick = () => {
      const now = online.now();
      setLiveNow(now);
      const left = Math.ceil(PICK_SECONDS - Math.max(0, now - online.state.turnAt) / 1000);
      setTimeLeft(Math.max(0, Math.min(PICK_SECONDS, left)));
      const mine = turn === online.seat;
      const overdue = now > online.state.turnAt + PICK_SECONDS * 1000 + (mine ? 0 : DUEL_PICK_GRACE_MS);
      if (overdue && autoFired.current !== online.version) {
        autoFired.current = online.version;
        const opts = playable(pool, rosters[turn], taken);
        if (opts.length) {
          const m = opts[Math.floor(Math.random() * opts.length)];
          pick(m, usableAs(m, rosters[turn], taken)[0]);
        }
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [mode, online, done, pool, turn, rosters, taken, pick]);

  // Bot thinks for a moment, then picks.
  useEffect(() => {
    if (!isBotTurn || !ready || done || !pool) return;
    const t = setTimeout(() => {
      const b = botPick(Math.random, pool, rosters[1], taken);
      pick(b.movie, b.as);
    }, 1100);
    return () => clearTimeout(t);
  }, [isBotTurn, ready, done, pool, rosters, taken, pick]);

  // Save today's best Daily score on this device.
  useEffect(() => {
    if (mode !== "daily" || !done) return;
    const total = rosterTotal(rosters[0]);
    try {
      const key = `goat-daily-${todayKey()}`;
      const prev = Number(localStorage.getItem(key) ?? 0);
      if (total > prev) localStorage.setItem(key, String(total));
      recordDailyPlay();
    } catch {
      /* storage blocked — fine */
    }
    // Profile stats (signed-in players only; the server keeps the day's best).
    const possible = best[0].reduce((n, x) => n + x, 0);
    const acc = possible > 0 ? Math.min(100, Math.round((total / possible) * 100)) : null;
    recordGoatAction(todayKey(), total, rosters[0], acc).catch(() => {});
  }, [mode, done, rosters, best]);

  const reroll = () => {
    if (!pool || rerolls[turn] < 1) return;
    setRerolls((r) => r.map((n, i) => (i === turn ? n - 1 : n)));
    const step = rosters.reduce((n, r) => n + Object.values(r).filter(Boolean).length, 0);
    const nextPool = spinPool(randFor(mode ?? "versus", `p${step}-reroll`), rosters[turn], taken, [...usedPools, pool.label]);
    setPool(nextPool);
    setUsedPools((u) => [...u, nextPool.label]);
    setTimeLeft(PICK_SECONDS);
    if (mode === "online") {
      online?.onMove({ rosters, turn, pool: nextPool, rerolls: rerolls.map((n, i) => (i === turn ? n - 1 : n)), lastPick, usedPools: [...usedPools, nextPool.label], best });
    }
  };

  const share = async () => {
    const total = rosterTotal(rosters[0]);
    const lines = slots.map((s) => {
      const v = rosters[0][s.key]!;
      const p = parsePersonKey(v);
      return `${s.label}: ${p ? p.name : MOVIE_BY_ID.get(v)?.title} (${valueOf(v)})`;
    });
    const possible = best[0].reduce((n, x) => n + x, 0);
    const acc = possible > 0 ? ` · ${Math.min(100, Math.round((total / possible) * 100))}% accuracy` : "";
    const text = `FlicksPicks GOAT Draft — ${todayKey()}\n${total} pts${acc}\n${lines.join("\n")}\nflicks-picks-app.vercel.app/arcade/goat`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* clipboard blocked */
    }
  };

  // ── Menu ──────────────────────────────────────────────────────────────────
  if (!mode) {
    const dailyBody =
      saved.daily === "done"
        ? "You've played today. Tap to see your team and share your score."
        : saved.daily === "started"
          ? "Your Daily is waiting where you left it. Tap to keep drafting."
          : "New spins every day: decades, studios, directors, stars and more. Fill every genre, two flex spots, a star and a director.";
    return (
      <div className={cn("grid gap-4", practice ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
        {!practice && <ModeCard icon={<CalendarDays className="size-6" />} title="Daily Draft" body={dailyBody} onClick={() => start("daily")} accent />}
        <ModeCard icon={<Users className="size-6" />} title="Versus" body={saved.versus ? "Your game is saved. Tap to pick up where you left off." : "Pass the phone. Two teams take turns picking, and the higher score wins."} onClick={() => start("versus")} />
        <ModeCard icon={<Bot className="size-6" />} title="vs Bot" body={saved.bot ? "Your game is saved. Tap to pick up where you left off." : "Practice against a bot that knows its movies. Mostly."} onClick={() => start("bot")} />
      </div>
    );
  }

  // Start screen: nothing is timed until you're ready.
  if (!ready && !done) {
    const picked = rosters.slice(0, teams).flatMap((r) => Object.values(r)).filter(Boolean).length;
    return (
      <div className="space-y-6">
        {mode !== "daily" ? <button onClick={() => setMode(null)} className="text-sm text-muted-foreground hover:text-foreground">← Modes</button> : <span />}
        <div className="mx-auto max-w-md space-y-4 rounded-2xl border bg-card/40 p-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">{mode === "daily" ? "Daily Draft" : mode === "bot" ? "vs Bot" : "Versus"}</p>
          <p className="text-2xl font-black">{picked ? "Pick up where you left off" : `${slots.length} spots to fill`}</p>
          <p className="text-sm text-muted-foreground">
            Each spin gives you {PICK_SECONDS} seconds to pick a movie, its star or its director. The clock starts when you press Start.
          </p>
          <button onClick={() => { setTimeLeft(PICK_SECONDS); setReady(true); }} className="rounded-full bg-primary px-8 py-3 text-base font-bold text-primary-foreground shadow-lg transition hover:scale-[1.03]">
            {picked ? "Continue" : "Start"}
          </button>
        </div>
      </div>
    );
  }

  const totals = rosters.map(rosterTotal);
  // Accuracy: your points vs the best single pick each of your spins offered.
  const accuracy = best.map((list, i) => {
    const possible = list.reduce((n, x) => n + x, 0);
    return possible > 0 ? Math.min(100, Math.round((totals[i] / possible) * 100)) : null;
  });
  // Winner's index, -1 for a tie at the top (null while drafting or solo).
  const topScore = Math.max(...totals.slice(0, teams));
  const leaders = totals.slice(0, teams).map((t, i) => (t === topScore ? i : -1)).filter((i) => i >= 0);
  const winner = teams > 1 && done ? (leaders.length > 1 ? -1 : leaders[0]) : null;
  const teamName = (i: number) =>
    mode === "online" && online ? (i === online.seat ? "You" : online.names[i]) : mode === "bot" ? (i === 0 ? "You" : "Bot") : mode === "daily" ? "Your team" : `Team ${i === 0 ? "A" : "B"}`;

  return (
    <div className="space-y-6">
      {mode !== "online" && <div className="flex items-center justify-between">
        {mode !== "daily" ? <button onClick={() => setMode(null)} className="text-sm text-muted-foreground hover:text-foreground">← Modes</button> : <span />}
        {mode !== "daily" && (
          <button onClick={() => start(mode, true)} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <RotateCcw className="size-3.5" /> New game
          </button>
        )}
      </div>}

      {/* Rosters */}
      <div className={cn("grid gap-6", teams > 1 && "md:grid-cols-2")}>
        {rosters.slice(0, teams).map((roster, i) => (
          <div key={i} className={cn("min-w-0 space-y-2 transition-opacity", teams > 1 && !done && turn !== i && "opacity-55")}>
            <p className="text-center text-lg font-black tracking-wide sm:text-xl">
              {teamName(i).toUpperCase()} : <span className="tabular-nums">{totals[i].toFixed(1)}</span> PTS
              {winner === i && <Trophy className="ml-2 inline size-5 text-[oklch(0.82_0.16_80)]" />}
            </p>
            {slots.map((s) => {
              const v = roster[s.key];
              const person = v ? parsePersonKey(v) : null;
              const m = v && !person ? MOVIE_BY_ID.get(v) : null;
              const fresh = !!v && lastPick?.team === i && lastPick.id === v;
              return (
                <div key={s.key} className="flex min-w-0 items-stretch gap-2">
                  <div className={cn("flex w-24 shrink-0 items-center justify-center rounded-sm px-1 text-center text-[10px] font-black leading-tight text-black sm:w-28 sm:text-xs", TEAM_COLORS[i])}>{s.label}</div>
                  <div className={cn("flex h-14 min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-sm border-2 px-3 py-1.5", v ? "border-border" : "border-dashed border-border/60", fresh && "animate-in fade-in zoom-in-95 border-primary")}>
                    {person ? (
                      <>
                        <span className="flex size-9 items-center justify-center rounded-full bg-muted text-base">{person.kind === "star" ? <Star className="size-4" /> : <Clapperboard className="size-4" />}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{person.name}</p>
                          <p className="text-[11px] text-muted-foreground">{person.kind === "star" ? "Star" : "Director"}</p>
                        </div>
                        <span className="text-sm font-bold tabular-nums">{personScore(person.kind, person.name)}</span>
                      </>
                    ) : m ? (
                      <>
                        <Poster src={posters[m.id]} title={m.title} className="h-10 w-7" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{m.title}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{m.year} · {m.director}</p>
                        </div>
                        <span className="text-sm font-bold tabular-nums">{goatScore(m).total}</span>
                      </>
                    ) : (
                      <span className="truncate text-sm text-muted-foreground">+ {hintFor(s)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Draft from pool */}
      {!done && pool && (
        <div className="space-y-4 rounded-2xl border bg-card/40 p-4 sm:p-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {teams > 1 ? `${teamName(turn)} drafting from` : "Drafting from"} · {POOL_KIND_LABEL[pool.kind]}
            </p>
            <div className="rounded-xl bg-primary px-6 py-3 text-xl font-black text-primary-foreground shadow-lg sm:text-2xl">
              {pool.label}
            </div>
            <div className="flex items-center gap-4 text-sm">
              {!isBotTurn && (
                <span className={cn("flex items-center gap-1 font-bold tabular-nums", timeLeft <= 5 && "text-destructive")}>
                  <Timer className="size-4" /> {timeLeft}s
                </span>
              )}
              {isBotTurn || waitingOnline ? (
                <span className="text-muted-foreground">
                  {isBotTurn ? "Bot is thinking…" : online && turn !== online.seat ? `${online.names[turn]} is picking…` : "Get ready…"}
                </span>
              ) : (
                <button onClick={reroll} disabled={rerolls[turn] < 1} className="flex items-center gap-1 text-primary disabled:text-muted-foreground disabled:line-through">
                  <Dices className="size-4" /> Re-spin ({rerolls[turn]} left)
                </button>
              )}
            </div>
          </div>
          {/* How picking works: every movie offers three different picks */}
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs">
            <span className="font-semibold text-foreground">Every movie = 3 ways to pick:</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 font-semibold text-primary"><Film className="size-3" /> the movie</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/15 px-2 py-0.5 font-semibold text-sky-300"><Star className="size-3" /> its star</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-400/15 px-2 py-0.5 font-semibold text-fuchsia-300"><Clapperboard className="size-3" /> its director</span>
            <span className="text-muted-foreground">Scores stay hidden until you choose.</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {options.map((m) => {
              const slot = bestSlot(m, rosters[turn]);
              const ways = usableAs(m, rosters[turn], taken);
              const slotLabel = slot ? slotOf(slot)?.label : undefined;
              const choice = "flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35";
              return (
                <div key={m.id} className="group flex flex-col text-left">
                  <button disabled={isBotTurn || waitingOnline || !ways.includes("movie")} onClick={() => pick(m, "movie")} className="block w-full disabled:cursor-not-allowed disabled:opacity-60">
                    <Poster src={posters[m.id]} title={m.title} className="aspect-[2/3] w-full transition group-hover:-translate-y-1 group-hover:ring-2 group-hover:ring-primary" />
                  </button>
                  <p className="mt-1 line-clamp-2 h-8 text-xs font-semibold leading-tight">{m.title} <span className="font-normal text-muted-foreground">({m.year})</span></p>
                  <div className="mt-1.5 space-y-1">
                    <button disabled={isBotTurn || waitingOnline || !ways.includes("movie")} onClick={() => pick(m, "movie")} className={cn(choice, "border-primary/50 bg-primary/10 text-primary hover:bg-primary/20")}>
                      <Film className="size-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">Movie</span>
                      <span className="shrink-0 text-[9px] uppercase opacity-80">{ways.includes("movie") ? slotLabel : "Full"}</span>
                    </button>
                    <button disabled={isBotTurn || waitingOnline || !ways.includes("star")} onClick={() => pick(m, "star")} className={cn(choice, "border-sky-400/50 bg-sky-400/10 text-sky-200 hover:bg-sky-400/20")}>
                      <Star className="size-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{m.lead}</span>
                      <span className="shrink-0 text-[9px] uppercase opacity-80">Star</span>
                    </button>
                    <button disabled={isBotTurn || waitingOnline || !ways.includes("director")} onClick={() => pick(m, "director")} className={cn(choice, "border-fuchsia-400/50 bg-fuchsia-400/10 text-fuchsia-200 hover:bg-fuchsia-400/20")}>
                      <Clapperboard className="size-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{m.director}</span>
                      <span className="shrink-0 text-[9px] uppercase opacity-80">Director</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Results */}
      {done && (
        <div className="space-y-3 rounded-2xl border bg-card/40 p-6 text-center">
          {mode === "daily" ? (
            <>
              <p className="text-3xl font-black">{totals[0].toFixed(1)} pts</p>
              {accuracy[0] !== null && (
                <p className="text-sm">
                  <span className="font-bold text-primary">{accuracy[0]}% accuracy</span>{" "}
                  <span className="text-muted-foreground">vs the best pick on every spin you got</span>
                </p>
              )}
              <p className="text-sm text-muted-foreground">Today&apos;s Daily is in the books. New spins tomorrow.</p>
              <p className="text-sm font-semibold">{Math.max(readStreak().count, 1)}-day streak · new spins tomorrow</p>
              <button onClick={share} className="mx-auto flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                {copied ? <Check className="size-4" /> : <Share2 className="size-4" />} {copied ? "Copied!" : "Copy my results"}
              </button>
              <ShareToLobby game="goat_daily" roundKey={todayKey()} />
            </>
          ) : (
            <>
              <p className="text-2xl font-black">
                {winner === -1
                  ? leaders.length < teams
                    ? `Tie at the top: ${leaders.map(teamName).join(" & ")}`
                    : "It's a tie!"
                  : `${teamName(winner!)} win${teamName(winner!) === "You" ? "" : "s"}!`}
              </p>
              {accuracy.some((a) => a !== null) && (
                <p className="text-sm text-muted-foreground">
                  Accuracy: {accuracy.slice(0, teams).map((a, i) => `${teamName(i)} ${a ?? "–"}%`).join(" · ")}
                  <span className="block text-xs">How close each team came to the best pick on every spin</span>
                </p>
              )}
            </>
          )}
          {mode === "daily" ? (
            <button onClick={() => start("bot", true)} className="text-sm text-primary underline underline-offset-4">Practice vs Bot</button>
          ) : mode !== "online" ? (
            <button onClick={() => start(mode, true)} className="text-sm text-primary underline underline-offset-4">Play again</button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ModeCard({ icon, title, body, onClick, accent }: { icon: React.ReactNode; title: string; body: string; onClick: () => void; accent?: boolean }) {
  return (
    <button onClick={onClick} className={cn("glass-card rounded-2xl border p-6 text-left transition hover:-translate-y-1 hover:border-primary/60", accent && "border-primary/50")}>
      <div className="mb-3 text-primary">{icon}</div>
      <p className="text-lg font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </button>
  );
}

export function Poster({ src, title, className }: { src?: string; title: string; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-md bg-linear-to-br from-muted to-background", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={title} loading="lazy" className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center p-1 text-center text-[9px] font-bold leading-tight text-muted-foreground">{title}</div>
      )}
    </div>
  );
}
