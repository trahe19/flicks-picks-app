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
  title: string;
  poster_url: string | null;
  release_date: string;
  points: number;
  month: number;
}

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Snake order: which team picks at overall pick i (0-based). */
function teamFor(i: number, teams: number) {
  const round = Math.floor(i / teams);
  const k = i % teams;
  return round % 2 === 0 ? k : teams - 1 - k;
}

type Pick = { team: number; movie: MockMovie; round: number; pick: number };

/** Bots take the best projection available, with a little noise so drafts differ. */
function runBots(list: Pick[], pool: MockMovie[], teams: number, me: number, total: number): Pick[] {
  const out = [...list];
  const used = new Set(out.map((p) => p.movie.id));
  while (out.length < total && out.length < pool.length && teamFor(out.length, teams) !== me) {
    const team = teamFor(out.length, teams);
    const options = pool.filter((m) => !used.has(m.id)).slice(0, 6);
    const choice = options[Math.min(options.length - 1, Math.floor(Math.random() ** 2 * options.length))];
    used.add(choice.id);
    out.push({ team, movie: choice, round: Math.floor(out.length / teams) + 1, pick: out.length + 1 });
  }
  return out;
}

/** Practice draft against bots, entirely in the browser. Nothing is saved. */
export function MockDraft({ pool, months, storageKey }: { pool: MockMovie[]; months: number[]; storageKey: string }) {
  const [teams, setTeams] = useState(8);
  const [slot, setSlot] = useState(1);
  const rounds = months.length + 3;
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<"players" | "team" | "board">("players");
  const [viewTeam, setViewTeam] = useState<number | null>(null);

  // Your mock draft stays on this device if you leave mid-draft.
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const d = JSON.parse(raw) as { teams: number; slot: number; picks: Pick[] | null };
      const ids = new Set(pool.map((m) => m.id));
      if (d.picks && !d.picks.every((p) => ids.has(p.movie.id))) return;
      /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from this device's storage */
      setTeams(d.teams);
      setSlot(d.slot);
      setPicks(d.picks);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      /* storage blocked */
    }
  }, [storageKey, pool]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ teams, slot, picks }));
    } catch {
      /* storage blocked */
    }
  }, [storageKey, teams, slot, picks]);

  const taken = useMemo(() => new Set((picks ?? []).map((p) => p.movie.id)), [picks]);
  const available = pool.filter((m) => !taken.has(m.id));
  const total = teams * rounds;
  const done = !!picks && picks.length >= Math.min(total, pool.length);
  const me = slot - 1;

  const start = () => setPicks(runBots([], pool, teams, me, total));
  const pick = (m: MockMovie) => {
    if (!picks || done || teamFor(picks.length, teams) !== me) return;
    setPicks(runBots([...picks, { team: me, movie: m, round: Math.floor(picks.length / teams) + 1, pick: picks.length + 1 }], pool, teams, me, total));
  };

  if (!picks) {
    return (
      <div className="space-y-4 rounded-2xl border p-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm font-medium">
            Teams
            <select value={teams} onChange={(e) => { setTeams(Number(e.target.value)); setSlot(1); }} className="mt-1 block rounded-md border bg-background px-3 py-2">
              {[4, 6, 8, 10, 12].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Your pick
            <select value={slot} onChange={(e) => setSlot(Number(e.target.value))} className="mt-1 block rounded-md border bg-background px-3 py-2">
              {Array.from({ length: teams }, (_, i) => (
                <option key={i} value={i + 1}>#{i + 1}</option>
              ))}
            </select>
          </label>
          <Button onClick={start}>Start mock draft</Button>
        </div>
        <p className="text-xs text-muted-foreground">{rounds} rounds, snake order. Bots draft by projection. Nothing is saved.</p>
      </div>
    );
  }

  const mine = picks.filter((p) => p.team === me);
  const teamName = (t: number) => (t === me ? "You" : `Bot ${t < me ? t + 1 : t}`);
  const shownTeam = viewTeam ?? me;
  const rosterOf = (t: number) =>
    picks.filter((p) => p.team === t).map((p) => ({ id: p.movie.id, title: p.movie.title, poster_url: p.movie.poster_url, release_date: p.movie.release_date, round: p.round, pick: p.pick, points: p.movie.points }));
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
    <MockBoard picks={picks} teams={teams} rounds={rounds} me={me} teamName={teamName} months={months} onPickTeam={(t) => { setViewTeam(t); setTab("team"); }} />
  );

  if (done) {
    const graded = gradeDraft(
      Array.from({ length: teams }, (_, t) => ({
        critic_id: String(t),
        picks: picks.filter((p) => p.team === t).map((p): GradedPick => ({ round: p.round, pick: p.pick, key: p.movie.id, title: p.movie.title, proj: p.movie.points, month: p.movie.month })),
      })),
      months
    );
    const g = graded[me];
    const rank = [...graded].sort((a, b) => b.total - a.total).findIndex((x) => x.critic_id === String(me)) + 1;
    if (tab === "team") return <div className="space-y-4">{tabs}{teamView}</div>;
    if (tab === "board") return <div className="space-y-4">{tabs}{boardView}</div>;
    return (
      <div className="space-y-4">
        {tabs}
        <div className="rounded-2xl border p-4 text-center">
          <p className="text-sm text-muted-foreground">Your grade</p>
          <p className="text-5xl font-black text-primary">{g.grade}</p>
          <p className="text-sm text-muted-foreground">
            {g.total.toFixed(1)} projected points · #{rank} of {teams}
            {g.emptyMonths.length ? ` · no movie in ${g.emptyMonths.map((m) => MONTHS[m]).join(", ")}` : ""}
          </p>
          <Button className="mt-3" variant="outline" onClick={() => setPicks(null)}>Draft again</Button>
        </div>
        <ul className="grid gap-1 sm:grid-cols-2">
          {mine.map((p) => (
            <li key={p.movie.id} className="flex items-center gap-2 rounded-lg bg-muted/30 p-1.5 text-sm">
              <span className="w-8 text-xs text-muted-foreground">R{p.round}</span>
              <MiniPoster src={p.movie.poster_url} title={p.movie.title} className="h-9 w-6" />
              <span className="flex-1 truncate">{p.movie.title}</span>
              <span className="text-xs tabular-nums">{p.movie.points.toFixed(1)}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const shown = available.filter((m) => m.title.toLowerCase().includes(filter.toLowerCase())).slice(0, 60);
  const covered = new Set(mine.map((p) => p.movie.month));
  const upcoming = Array.from({ length: Math.min(8, total - picks.length) }, (_, k) => picks.length + k);
  const clock = (
    <div className="flex items-center gap-3 overflow-hidden rounded-xl border border-primary/40 bg-primary/5 px-4 py-2.5">
      <div className="shrink-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">On the clock</p>
        <p className="text-sm font-bold">You · Round {Math.floor(picks.length / teams) + 1}, pick {picks.length + 1}</p>
      </div>
      <ol className="flex min-w-0 gap-1.5 overflow-x-auto">
        {upcoming.slice(1).map((i) => {
          const t = teamFor(i, teams);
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
        <ul className="max-h-[60vh] space-y-1 overflow-y-auto rounded-xl border p-1">
          {shown.map((m) => (
            <li key={m.id}>
              <button onClick={() => pick(m)} className="flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm hover:bg-accent">
                <MiniPoster src={m.poster_url} title={m.title} className="h-10 w-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.title}</span>
                  <span className={cn("block text-xs", covered.has(m.month) ? "text-muted-foreground" : "text-emerald-400")}>
                    {formatRelease(m.release_date)}
                    {!covered.has(m.month) && " · fills a month"}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{m.points.toFixed(1)}</span>
              </button>
            </li>
          ))}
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
        <ul className="space-y-1 text-sm">
          {mine.map((p) => (
            <li key={p.movie.id} className="flex items-center gap-2 truncate rounded bg-muted/30 px-2 py-1">
              <span className="size-2 shrink-0 rounded-full" style={{ background: monthColor(p.movie.month) }} />
              <span className="w-7 shrink-0 text-xs text-muted-foreground">{MONTHS[p.movie.month]}</span>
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
function MockBoard({ picks, teams, rounds, me, teamName, months, onPickTeam }: { picks: Pick[]; teams: number; rounds: number; me: number; teamName: (t: number) => string; months: number[]; onPickTeam: (t: number) => void }) {
  const at = new Map(picks.map((p) => [p.pick - 1, p]));
  const next = picks.length;
  return (
    <div className="space-y-2">
      <MonthLegend months={months} />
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
                  const idx = r * teams + (r % 2 === 0 ? t : teams - 1 - t);
                  const p = at.get(idx);
                  return (
                    <td key={t} className="p-1">
                      {p ? (
                        <div className={cn("rounded-md border-l-4 px-2 py-1.5", t === me && "ring-1 ring-primary/60")} style={{ borderColor: monthColor(p.movie.month), background: `${monthColor(p.movie.month)}1f` }}>
                          <p className="truncate font-semibold text-foreground">{p.movie.title}</p>
                          <p className="text-[10px] tabular-nums text-muted-foreground">{MONTHS[p.movie.month]} · #{idx + 1}</p>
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
