"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { gradeDraft, type GradedPick } from "@/utils/draft-grades";
import { cn } from "@/lib/utils";
import { MonthRoster, MonthLegend } from "@/components/draft/MonthRoster";
import { monthColor } from "@/utils/month-colors";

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
export function MockDraft({ pool, months, storageKey, hindsight = false }: { pool: MockMovie[]; months: number[]; storageKey: string; hindsight?: boolean }) {
  const hasTalent = pool.some((m) => m.kind !== "movie");
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const { teams, slot, format } = settings;
  const slots: Slots = {
    movie: months.length + settings.bench,
    actor: hasTalent ? settings.actors : 0,
    director: hasTalent ? settings.directors : 0,
  };
  const movieSlots = slots.movie;
  const rounds = slots.movie + slots.actor + slots.director;
  const talentOn = slots.actor + slots.director > 0;
  const [kindFilter, setKindFilter] = useState<"all" | Kind>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<"players" | "team" | "board">("players");
  const [viewTeam, setViewTeam] = useState<number | null>(null);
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

  const start = () => setPicks(runBots([], pool, teams, format, me, total, slots));
  const pick = (m: MockMovie) => {
    if (!picks || done || teamFor(picks.length, teams, format) !== me) return;
    const needs = needsFor(me, picks, slots);
    if (needs[m.kind] <= 0) {
      setNotice(
        m.kind === "movie"
          ? "Your movie spots are full. Pick an actor or director."
          : slots[m.kind] === 0
            ? `This draft has no ${m.kind}s. Turn them on in the settings next time.`
            : `You've drafted all your ${m.kind}s.`
      );
      return;
    }
    setNotice(null);
    setPicks(runBots([...picks, { team: me, movie: m, round: Math.floor(picks.length / teams) + 1, pick: picks.length + 1 }], pool, teams, format, me, total, slots));
  };

  if (!picks) {
    const field = "mt-1 block w-full rounded-md border bg-background px-3 py-2 text-sm";
    const num = (max: number) => Array.from({ length: max + 1 }, (_, i) => <option key={i} value={i}>{i}</option>);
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
                <option key={n} value={n}>{n}</option>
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
              <option value="snake">Snake (order flips each round)</option>
              <option value="linear">Linear (same order every round)</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            Bench movies
            <select value={settings.bench} onChange={(e) => set({ bench: Number(e.target.value) })} className={field}>{num(6)}</select>
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Extra movies on top of one per month</span>
          </label>
          {hasTalent && (
            <>
              <label className="text-sm font-medium">
                Actors
                <select value={settings.actors} onChange={(e) => set({ actors: Number(e.target.value) })} className={field}>
                  <option value={0}>Off</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">
                Directors
                <select value={settings.directors} onChange={(e) => set({ directors: Number(e.target.value) })} className={field}>
                  <option value={0}>Off</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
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
    <nav className="flex gap-1 border-b">
      {[
        { id: "players" as const, label: done ? "Results" : "Players" },
        { id: "team" as const, label: "Rosters" },
        { id: "board" as const, label: "Draft board" },
      ].map((t) => (
        <button
          key={t.id}
          onClick={() => setTab(t.id)}
          className={cn("-mb-px border-b-2 px-4 py-2 text-sm font-semibold", tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
  const teamView = (
    <MonthRoster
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

  if (done) {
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

  const myNeeds = needsFor(me, picks, slots);
  const shown = available
    .filter((m) => (kindFilter === "all" ? true : m.kind === kindFilter))
    .filter((m) => m.title.toLowerCase().includes(filter.toLowerCase()) || (m.note ?? "").toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => b.points - a.points)
    .slice(0, 60);
  const covered = new Set(mine.filter((p) => p.movie.kind === "movie").map((p) => p.movie.month));
  const upcoming = Array.from({ length: Math.min(8, total - picks.length) }, (_, k) => picks.length + k);
  const clock = (
    <div className="flex items-center gap-3 overflow-hidden rounded-xl border border-primary/40 bg-primary/5 px-4 py-2.5">
      <div className="shrink-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">On the clock</p>
        <p className="text-sm font-bold">You · Round {Math.floor(picks.length / teams) + 1}, pick {picks.length + 1}</p>
      </div>
      <ol className="flex min-w-0 gap-1.5 overflow-x-auto">
        {upcoming.slice(1).map((i) => {
          const t = teamFor(i, teams, format);
          return (
            <li key={i} className={cn("shrink-0 rounded-md border px-2 py-1 text-center text-[11px]", t === me ? "border-primary/60 text-primary" : "border-white/10 text-muted-foreground")}>
              <span className="block font-semibold">{teamName(t)}</span>
              <span className="block tabular-nums opacity-70">#{i + 1}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
  if (tab === "team") return <div className="space-y-4">{clock}{tabs}{teamView}</div>;
  if (tab === "board") return <div className="space-y-4">{clock}{tabs}{boardView}</div>;
  return (
    <div className="space-y-4">
    {clock}
    {tabs}
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            Round {Math.floor(picks.length / teams) + 1} · your pick
          </p>
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search" className="w-40 rounded-md border bg-transparent px-2 py-1 text-sm" />
        </div>
        {talentOn && (
          <div className="flex flex-wrap gap-1">
            {([
              { id: "all", label: "All" },
              { id: "movie", label: `Movies · ${Math.max(0, myNeeds.movie)} left` },
              { id: "actor", label: `Actors · ${Math.max(0, myNeeds.actor)} left` },
              { id: "director", label: `Directors · ${Math.max(0, myNeeds.director)} left` },
            ] as const).filter((f) => f.id === "all" || f.id === "movie" || slots[f.id] > 0).map((f) => (
              <button
                key={f.id}
                onClick={() => setKindFilter(f.id)}
                className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition", kindFilter === f.id ? "border-primary bg-primary text-primary-foreground" : "border-white/15 text-muted-foreground hover:text-foreground")}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
        {notice && <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{notice}</p>}
        <ul className="max-h-[60vh] space-y-1 overflow-y-auto rounded-xl border p-1">
          {shown.map((m) => {
            const full = myNeeds[m.kind] <= 0;
            return (
              <li key={m.id}>
                <button onClick={() => pick(m)} className={cn("flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm hover:bg-accent", full && "opacity-45")}>
                  {m.kind === "movie" ? (
                    <MiniPoster src={m.poster_url} title={m.title} className="h-10 w-7" />
                  ) : m.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.poster_url} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="size-9 shrink-0 rounded-full bg-white/10" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{m.title}</span>
                      {m.kind !== "movie" && (
                        <span className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase text-black" style={{ background: pickColor(m) }}>{pickTag(m)}</span>
                      )}
                    </span>
                    {m.kind === "movie" ? (
                      <span className={cn("block text-xs", covered.has(m.month) ? "text-muted-foreground" : "text-emerald-400")}>
                        {formatRelease(m.release_date)}
                        {!covered.has(m.month) && " · fills a month"}
                      </span>
                    ) : (
                      <span className="block truncate text-xs text-muted-foreground">{m.note}</span>
                    )}
                  </span>
                  <span className="font-bold tabular-nums">{m.points.toFixed(1)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <aside className="space-y-3">
        <div>
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold">Your team</p>
            <button onClick={() => { setViewTeam(me); setTab("team"); }} className="text-xs font-medium text-primary hover:underline">Full roster</button>
          </div>
          <div className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
            {months.map((m) => (
              <span key={m} title={MONTHS[m]} className={cn("flex h-6 items-center justify-center rounded text-[9px] font-bold", covered.has(m) ? "text-black" : "border border-dashed border-white/20 text-white/40")} style={covered.has(m) ? { background: monthColor(m) } : undefined}>
                {MONTHS[m][0]}
              </span>
            ))}
          </div>
        </div>
        {talentOn && (
          <p className="text-xs text-muted-foreground">
            Movies {movieSlots - myNeeds.movie}/{movieSlots}
            {slots.actor > 0 && ` · Actors ${slots.actor - myNeeds.actor}/${slots.actor}`}
            {slots.director > 0 && ` · Directors ${slots.director - myNeeds.director}/${slots.director}`}
          </p>
        )}
        <ul className="space-y-1 text-sm">
          {mine.map((p) => (
            <li key={p.movie.id} className="flex items-center gap-2 truncate rounded bg-muted/30 px-2 py-1">
              <span className="size-2 shrink-0 rounded-full" style={{ background: pickColor(p.movie) }} />
              <span className="w-12 shrink-0 text-xs text-muted-foreground">{pickTag(p.movie)}</span>
              <span className="truncate">{p.movie.title}</span>
            </li>
          ))}
          {!mine.length && <li className="text-xs text-muted-foreground">No picks yet.</li>}
        </ul>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent picks</p>
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {picks.slice(-5).reverse().map((p) => (
              <li key={p.pick} className="truncate"><span className="tabular-nums">#{p.pick}</span> {teamName(p.team)}: <span className="text-foreground">{p.movie.title}</span></li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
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
