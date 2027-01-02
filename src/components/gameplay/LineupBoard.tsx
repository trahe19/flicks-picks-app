"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Lock, Trash2, Plus, ArrowUp, ArrowDown, ArrowLeftRight, Clapperboard, User, Film } from "lucide-react";
import { cn } from "@/lib/utils";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { ScoreBadge } from "@/components/ratings/ScoreBadge";
import { setStarterAction, swapStarterAction, dropMovieAction, setTalentLineupAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import { monthColor } from "@/utils/month-colors";
import { roleLabel } from "@/utils/talent";
import type { LineupView, LineupEntry, LineupMonth } from "@/services/lineup.service";
import type { TalentSlotView } from "@/services/talent.service";

interface Props {
  today?: string; // the guild's date (simulation guilds run on their own calendar)
  guildId: string;
  view: LineupView;
  talent?: TalentSlotView[];
  currentMonth: number;
  pastMonths: number[];
}

const SHORT = ["", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/**
 * My Team, set up like a fantasy football roster: each month is a "position" with its starting
 * spots (movies, then the actor and director for that month). Empty spots say so and point to the
 * Vault. Everything not starting sits on the Backlot reserves at the bottom.
 */
export function LineupBoard({ guildId, view, talent = [], currentMonth, pastMonths, today }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  function act(id: string, fn: () => Promise<{ error?: string }>) {
    setError(null);
    setBusyId(id);
    startTransition(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      setBusyId(null);
    });
  }

  const day = today ?? new Date().toISOString().slice(0, 10);
  const upcoming = view.months.filter((m) => !pastMonths.includes(m.month));
  const past = view.months.filter((m) => pastMonths.includes(m.month) && m.entries.length > 0);
  const reserves = upcoming.flatMap((m) => m.entries.filter((e) => !e.starting).map((e) => ({ e, month: m.month })));
  const startingTalent = new Set(talent.filter((t) => !pastMonths.includes(t.month)).flatMap((t) => t.starters.map((s) => `${t.role}:${s.person_id}`)));
  const benchTalent = new Map<string, { name: string; role: "actor" | "director"; months: number[] }>();
  for (const t of talent) {
    if (pastMonths.includes(t.month)) continue;
    for (const c of t.candidates) {
      const k = `${t.role}:${c.person_id}`;
      if (startingTalent.has(k)) continue;
      const cur = benchTalent.get(k) ?? { name: c.name, role: t.role, months: [] };
      cur.months.push(t.month);
      benchTalent.set(k, cur);
    }
  }
  /** Not in theaters yet, so it can still move between starting and reserve. */
  const movable = (e: LineupEntry) => !e.locked && !(!!e.movie.release_date && e.movie.release_date <= day);
  const swap = (outId: string, inId: string) => act(inId, () => swapStarterAction(guildId, outId, inId));
  const openSpots = upcoming.reduce((n, m) => n + Math.max(0, view.maxStarters - m.starters), 0) + talent.filter((t) => !pastMonths.includes(t.month)).reduce((n, t) => n + Math.max(0, t.slots - t.starters.length), 0);

  return (
    <div className="space-y-8">
      {/* Roster summary, like the top of a fantasy team page */}
      <div className="grid grid-cols-3 gap-2 sm:max-w-lg">
        {[
          ["Movies", `${view.rosterCount}/${view.rosterLimit}`],
          ["Open spots", String(openSpots)],
          ["Reserves", String(reserves.length + benchTalent.size)],
        ].map(([k, v]) => (
          <div key={k} className="ticket rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <p className="eyebrow text-[11px] text-muted-foreground">{k}</p>
            <p className="num text-2xl text-primary">{v}</p>
          </div>
        ))}
      </div>

      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {/* Starters */}
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="display-title text-2xl">Starters</h2>
          <p className="text-xs text-muted-foreground">Up to {view.maxStarters} movies a month · lineups lock when a movie opens</p>
        </div>
        <div className="scoreboard divide-y divide-white/8 overflow-hidden">
          {upcoming.map((m) => (
            <MonthGroup
              key={m.month}
              m={m}
              maxStarters={view.maxStarters}
              talent={talent.filter((t) => t.month === m.month)}
              current={m.month === currentMonth}
              guildId={guildId}
              day={day}
              busyId={pending ? busyId : null}
              onBench={(e) => act(e.movie.id, () => setStarterAction(guildId, e.movie.id, false))}
              swapOptions={(e) => m.entries.filter((x) => !x.starting && movable(x) && movable(e))}
              onSwap={(e, inId) => swap(e.movie.id, inId)}
              onTalent={(v, ids) => act(`${v.role}-${v.month}`, () => setTalentLineupAction(guildId, v.month, v.role, ids))}
            />
          ))}
        </div>
      </section>

      {/* Backlot reserves */}
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="display-title text-2xl">Backlot reserves</h2>
          <p className="text-xs text-muted-foreground">{view.benchSize} reserve spots. Bench movies don&apos;t score. Start one, or swap it in for a starter from its month.</p>
        </div>
        {(
          <ul className="scoreboard divide-y divide-white/8 overflow-hidden">
            {reserves.map(({ e, month }) => (
              <li key={e.movie.id} className="flex items-center gap-3 px-4 py-2.5">
                <MonthChip month={month} small />
                <MovieLine e={e} day={day} />
                {(() => {
                  const mo = upcoming.find((x) => x.month === month);
                  const full = !!mo && mo.starters >= view.maxStarters;
                  const outs = full && movable(e) ? mo!.entries.filter((x) => x.starting && movable(x)) : [];
                  return outs.length ? (
                    <SwapPicker label="Swap in for" options={outs} busy={pending && busyId === e.movie.id} onPick={(outId) => swap(outId, e.movie.id)} />
                  ) : null;
                })()}
                <RowActions
                  e={e}
                  day={day}
                  busy={pending && busyId === e.movie.id}
                  up={(() => {
                    const mo = upcoming.find((x) => x.month === month);
                    return mo && mo.starters >= view.maxStarters ? undefined : () => act(e.movie.id, () => setStarterAction(guildId, e.movie.id, true));
                  })()}
                  drop={() => {
                    if (confirm(`Drop ${e.movie.title}? It goes back into the Vault for anyone to bid on.`)) act(e.movie.id, () => dropMovieAction(guildId, e.movie.id));
                  }}
                />
              </li>
            ))}
            {Array.from({ length: Math.max(0, view.benchSize - reserves.length) }).map((_, i) => (
              <li key={`open-reserve-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                <span className="eyebrow h-7 w-11 shrink-0 rounded-md border border-dashed border-white/20 pt-1.5 text-center text-[10px] text-white/40">R{reserves.length + i + 1}</span>
                <OpenSlot text="Open reserve spot" href={`/guilds/${guildId}/vault`} cta="Claim in the Vault" icon={<Film className="size-4" />} />
              </li>
            ))}
            {[...benchTalent.entries()].map(([k, t]) => (
              <li key={k} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/8">
                  {t.role === "actor" ? <User className="size-4 text-primary" /> : <Clapperboard className="size-4 text-primary" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.role === "actor" ? "Actor" : "Director"} · can start in {t.months.map((x) => SHORT[x]).join(", ")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {view.futures.length > 0 && (
        <section className="rounded-xl border border-primary/40 p-4">
          <h3 className="mb-1 font-semibold">Future spot</h3>
          <p className="mb-2 text-xs text-muted-foreground">Next season&apos;s movie, held on your backlot. It takes a spot now and joins your roster when the next season starts.</p>
          <ul className="divide-y divide-white/8">
            {view.futures.map((e) => (
              <li key={e.movie.id} className="flex items-center gap-3 py-2">
                <MovieLine e={e} day={day} />
                <RowActions e={e} day={day} busy={false} drop={() => act(e.movie.id, () => dropMovieAction(guildId, e.movie.id))} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.undated.length > 0 && (
        <section className="rounded-xl border border-amber-500/30 p-4">
          <h3 className="mb-1 font-semibold">Not playing this season</h3>
          <p className="mb-2 text-xs text-muted-foreground">No release date, or the studio moved it out of April–December. These can&apos;t score, so think about dropping them.</p>
          <ul className="divide-y divide-white/8">
            {view.undated.map((e) => (
              <li key={e.movie.id} className="flex items-center gap-3 py-2">
                <MovieLine e={e} day={day} />
                <RowActions e={e} day={day} busy={false} drop={() => act(e.movie.id, () => dropMovieAction(guildId, e.movie.id))} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <details className="rounded-xl border border-white/10 p-4">
          <summary className="cursor-pointer font-semibold">Earlier months ({past.length})</summary>
          <div className="mt-3 space-y-3">
            {past.map((m) => (
              <div key={m.month} className="flex gap-3">
                <MonthChip month={m.month} small />
                <ul className="min-w-0 flex-1 space-y-2">
                  {m.entries.map((e) => (
                    <li key={e.movie.id} className="flex items-center gap-3">
                      <MovieLine e={e} day={day} />
                      <span className="eyebrow text-[11px] text-muted-foreground">{e.starting ? "Started" : "Reserve"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function MonthChip({ month, small = false }: { month: number; small?: boolean }) {
  return (
    <span
      className={cn("num flex shrink-0 items-center justify-center rounded-md text-black", small ? "h-7 w-11 text-base" : "h-10 w-14 text-xl")}
      style={{ background: monthColor(month) }}
    >
      {SHORT[month]}
    </span>
  );
}

function MonthGroup({
  m,
  maxStarters,
  talent,
  current,
  guildId,
  day,
  busyId,
  onBench,
  onTalent,
  swapOptions,
  onSwap,
}: {
  m: LineupMonth;
  maxStarters: number;
  talent: TalentSlotView[];
  current: boolean;
  guildId: string;
  day: string;
  busyId: string | null;
  onBench: (e: LineupEntry) => void;
  onTalent: (v: TalentSlotView, ids: string[]) => void;
  swapOptions: (e: LineupEntry) => LineupEntry[];
  onSwap: (e: LineupEntry, inId: string) => void;
}) {
  const starters = m.entries.filter((e) => e.starting);
  const open = Math.max(0, maxStarters - starters.length);
  return (
    <div className={cn("grid grid-cols-[3.5rem_1fr] gap-3 px-3 py-3 sm:grid-cols-[4.5rem_1fr] sm:px-4", current && "bg-[linear-gradient(90deg,rgba(255,51,71,0.10),transparent_55%)]")}>
      <div className="flex flex-col items-center gap-1 pt-1">
        <MonthChip month={m.month} />
        {current && <span className="eyebrow text-[10px] text-primary">Now</span>}
      </div>
      <ul className="min-w-0 divide-y divide-white/6">
        {starters.map((e, i) => (
          <li key={e.movie.id} className="flex items-center gap-3 py-2">
            <SlotTag>{`Movie ${i + 1}`}</SlotTag>
            <MovieLine e={e} day={day} />
            {swapOptions(e).length > 0 && <SwapPicker label="Swap with" options={swapOptions(e)} busy={busyId === e.movie.id} onPick={(inId) => onSwap(e, inId)} />}
            <RowActions e={e} day={day} busy={busyId === e.movie.id} down={() => onBench(e)} />
          </li>
        ))}
        {Array.from({ length: open }).map((_, i) => {
          const n = starters.length + i + 1;
          // Spot 1 empty means the month scores nothing.
          const first = n === 1;
          return (
            <li key={`open-${i}`} className="flex items-center gap-3 py-2">
              <SlotTag>{`Movie ${n}`}</SlotTag>
              <OpenSlot
                quiet={!first}
                text={
                  m.entries.length > starters.length
                    ? "Open · start one from your reserves"
                    : first
                      ? `No ${m.label} movie yet · this month scores zero`
                      : `Open spot · add another ${m.label} movie`
                }
                href={`/guilds/${guildId}/vault?month=${m.month}`}
                cta="Claim in the Vault"
                icon={<Film className="size-4" />}
              />
            </li>
          );
        })}
        {talent.map((v) =>
          Array.from({ length: v.slots }).map((_, i) => {
            const cur = v.starters[i];
            const options = v.candidates.filter((c) => !v.starters.some((s, j) => j !== i && s.person_id === c.person_id));
            const label = v.role === "actor" ? "Actor" : "Director";
            return (
              <li key={`${v.role}-${i}`} className="flex items-center gap-3 py-2">
                <SlotTag>{label}</SlotTag>
                {cur ? (
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <MiniPoster src={cur.profile_url} title={cur.name} className="size-10 rounded-full" />
                    <div className="min-w-0 flex-1">
                      {options.length > 1 && !v.locked ? (
                        <select
                          className="h-8 w-full max-w-xs truncate rounded-md border border-white/15 bg-transparent px-2 text-sm font-medium"
                          value={cur.person_id}
                          disabled={busyId === `${v.role}-${v.month}`}
                          onChange={(ev) => {
                            const ids = v.starters.map((s) => s.person_id);
                            ids[i] = ev.target.value;
                            onTalent(v, ids.filter(Boolean));
                          }}
                        >
                          {options.map((c) => (
                            <option key={c.person_id} value={c.person_id} className="bg-background">
                              {c.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="truncate text-sm font-medium">{cur.name}</p>
                      )}
                      <p className="truncate text-xs text-muted-foreground">
                        {cur.movies.map((x) => `${x.title} · ${roleLabel(v.role, x.billing)} · ${formatRelease(x.release_date)}`).join(" / ")}
                      </p>
                    </div>
                    {v.locked && <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Locked" />}
                  </div>
                ) : (
                  <OpenSlot
                    text={`Open · no ${v.role} of yours has ${/^[AEIOU]/.test(m.label) ? "an" : "a"} ${m.label} movie`}
                    href={`/guilds/${guildId}/vault?month=${m.month}&kind=${v.role}`}
                    cta={`Claim ${v.role === "actor" ? "an actor" : "a director"}`}
                    icon={v.role === "actor" ? <User className="size-4" /> : <Clapperboard className="size-4" />}
                  />
                )}
              </li>
            );
          }),
        )}
      </ul>
    </div>
  );
}

/** A small "Swap" menu: pick which movie trades places with this one. */
function SwapPicker({ label, options, busy, onPick }: { label: string; options: LineupEntry[]; busy: boolean; onPick: (id: string) => void }) {
  return (
    <label className="relative inline-flex shrink-0 items-center">
      <span className="sr-only">{label}</span>
      <select
        value=""
        disabled={busy}
        onChange={(ev) => ev.target.value && onPick(ev.target.value)}
        className="h-7 appearance-none rounded-full border border-primary/60 bg-primary/10 pl-7 pr-3 text-xs font-semibold text-primary disabled:opacity-50"
      >
        <option value="" className="bg-background text-foreground">Swap</option>
        {options.map((o) => (
          <option key={o.movie.id} value={o.movie.id} className="bg-background text-foreground">
            {label} {o.movie.title}
          </option>
        ))}
      </select>
      <ArrowLeftRight className="pointer-events-none absolute left-2.5 size-3 text-primary" />
    </label>
  );
}

function SlotTag({ children }: { children: React.ReactNode }) {
  return <span className="eyebrow hidden w-16 shrink-0 text-[11px] text-[#ff3347]/70 sm:block">{children}</span>;
}

function OpenSlot({ text, href, cta, icon, quiet = false }: { text: string; href: string; cta: string; icon: React.ReactNode; quiet?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-3", quiet && "opacity-70")}>
      <span className={cn("flex shrink-0 items-center justify-center rounded-md border border-dashed text-white/30", quiet ? "h-10 w-10 border-white/12" : "h-14 w-10 border-amber-400/40 text-amber-300/60")}>{icon}</span>
      <p className={cn("min-w-0 flex-1 truncate text-sm", quiet ? "text-muted-foreground" : "text-amber-200/80")}>{text}</p>
      <Link href={href} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", quiet ? "border border-white/15 text-muted-foreground hover:text-primary" : "bg-primary text-primary-foreground hover:opacity-90")}>
        <Plus className="size-3" /> {cta}
      </Link>
    </div>
  );
}

function MovieLine({ e, day }: { e: LineupEntry; day: string }) {
  const released = !!e.movie.release_date && e.movie.release_date <= day;
  // In a practice season, the movie page hides results the season hasn't reached yet.
  const asOf = day < new Date().toISOString().slice(0, 10) ? `?asOf=${day}` : "";
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <MiniPoster src={e.movie.poster_url} title={e.movie.title} />
      <div className="min-w-0 flex-1">
        <Link href={`/movies/${e.movie.id}${asOf}`} className="block truncate text-sm font-medium hover:underline">
          {e.movie.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          {released ? "Opened " : "Opens "}
          {formatRelease(e.movie.release_date)}
          {e.is_starter == null && e.starting && !released && " · auto"}
          {e.site_score && (
            <>
              {" · "}
              <ScoreBadge avg={e.site_score.avg} count={e.site_score.count} />
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function RowActions({ e, day, busy, up, down, drop }: { e: LineupEntry; day: string; busy: boolean; up?: () => void; down?: () => void; drop?: () => void }) {
  const released = !!e.movie.release_date && e.movie.release_date <= day;
  if (e.locked)
    return (
      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground" title="In theaters: locked until the month is final">
        <Lock className="size-3.5" /> Locked
      </span>
    );
  if (released) return null;
  return (
    <div className="flex shrink-0 items-center gap-1">
      {up && (
        <button type="button" disabled={busy} onClick={up} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50">
          <ArrowUp className="size-3" /> Start
        </button>
      )}
      {down && (
        <button type="button" disabled={busy} onClick={down} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-xs font-semibold hover:border-white/30 disabled:opacity-50">
          <ArrowDown className="size-3" /> Bench
        </button>
      )}
      {drop && (
        <button type="button" disabled={busy} onClick={drop} aria-label={`Drop ${e.movie.title}`} className="rounded-full p-1.5 text-muted-foreground hover:bg-white/5 hover:text-destructive">
          <Trash2 className="size-4" />
        </button>
      )}
    </div>
  );
}
