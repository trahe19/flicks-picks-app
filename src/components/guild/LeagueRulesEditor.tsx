"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BONUSES, CATEGORIES, type ScoringRules } from "@/utils/scoring-rules";
import { updateLeagueRulesAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";

function Toggle({ on, disabled, onClick, label }: { on: boolean; disabled?: boolean; onClick?: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors",
        on ? "bg-primary" : "bg-muted",
        disabled ? "cursor-default opacity-70" : "cursor-pointer"
      )}
    >
      <span className={cn("absolute top-0.5 size-4 rounded-full bg-background transition-all", on ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

/** Scoring categories and bonuses with on/off switches (commissioner edits, everyone sees). */
export function ScoringRulesEditor({ guildId, rules, canEdit }: { guildId: string; rules: ScoringRules; canEdit: boolean }) {
  const [draft, setDraft] = useState<ScoringRules>(rules);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(draft) !== JSON.stringify(rules);

  const row = (key: string, label: string, description: string, on: boolean, flip: () => void, extra?: string) => (
    <div key={key} className="flex items-center gap-3 border-b py-2.5 text-sm last:border-0">
      <div className="min-w-0 flex-1">
        <p className={cn("font-medium", !on && "text-muted-foreground line-through")}>
          {label} {extra && <span className="font-normal text-muted-foreground">{extra}</span>}
        </p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Toggle on={on} disabled={!canEdit} onClick={flip} label={`${label} ${on ? "on" : "off"}`} />
    </div>
  );

  return (
    <div>
      <p className="eyebrow pb-1 pt-2 text-muted-foreground">Categories</p>
      {CATEGORIES.map((c) =>
        row(c.key, c.label, c.description, draft.categories[c.key], () =>
          setDraft((d) => ({ ...d, categories: { ...d.categories, [c.key]: !d.categories[c.key] } }))
        )
      )}
      <p className="eyebrow pb-1 pt-4 text-muted-foreground">Bonuses</p>
      {BONUSES.map((b) =>
        row(
          b.key,
          b.label,
          b.description,
          draft.bonuses[b.key] !== false,
          () => setDraft((d) => ({ ...d, bonuses: { ...d.bonuses, [b.key]: d.bonuses[b.key] === false } })),
          "Bonus"
        )
      )}
      {canEdit && (
        <div className="flex items-center justify-end gap-3 pt-3">
          {error && <p className="text-xs text-destructive">{error}</p>}
          {saved && !dirty && <p className="text-xs text-primary">Saved. Open months were re-scored.</p>}
          <Button
            size="sm"
            disabled={!dirty || pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await updateLeagueRulesAction(guildId, { rules: draft });
                if (r.error) setError(r.error);
                else setSaved(true);
              })
            }
          >
            {pending ? "Saving…" : "Save scoring"}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Bench spots + starters per month. Roster size = months left + bench. Locked once the draft starts. */
/** The setting we'd suggest, shown next to a commissioner option. */
function Rec({ children }: { children: React.ReactNode }) {
  return <span className="ml-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">Recommended: {children}</span>;
}

export function RosterRulesEditor({
  guildId,
  bench,
  starters,
  monthsLeft,
  locked,
}: {
  guildId: string;
  bench: number;
  starters: number;
  monthsLeft: number;
  locked: boolean;
}) {
  const [b, setB] = useState(bench);
  const [s, setS] = useState(starters);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = b !== bench || s !== starters;
  const select = (value: number, set: (n: number) => void, opts: number[], id: string, rec?: number) => (
    <select
      id={id}
      value={value}
      disabled={locked}
      onChange={(e) => set(Number(e.target.value))}
      className="h-8 rounded-md border bg-transparent px-2 text-sm disabled:opacity-70"
    >
      {opts.map((o) => (
        <option key={o} value={o} className="bg-background">
          {o === rec ? `${o} (recommended)` : o}
        </option>
      ))}
    </select>
  );
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between border-b py-2">
        <label htmlFor="bench" className="text-muted-foreground">
          Backlot reserve spots <Rec>3</Rec>
        </label>
        {select(b, setB, [0, 1, 2, 3, 4, 5, 6, 8, 10], "bench", 3)}
      </div>
      <div className="flex items-center justify-between border-b py-2">
        <label htmlFor="starters" className="text-muted-foreground">
          Movie starters per month <Rec>2</Rec>
          <span className="block text-xs">2 rewards stacking a month and keeps the Vault busy. 3 means bigger swings, best for small guilds.</span>
        </label>
        {select(s, setS, [1, 2, 3, 4, 5], "starters", 2)}
      </div>
      <div className="flex items-center justify-between py-1">
        <span className="text-muted-foreground">Roster size</span>
        <span className="font-semibold">
          {monthsLeft + b} movies <span className="font-normal text-muted-foreground">({monthsLeft} months left + {b} reserves)</span>
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Draft any mix of release months you like: stack a big month or spread out. Each month, up to {s} of your movies from that month start and
        score. Backlot reserves are your bench: they don't score unless you move them into the starting lineup.
        {locked ? " Roster settings locked when the draft started." : ""}
      </p>
      {!locked && (
        <div className="flex items-center justify-end gap-3">
          {error && <p className="text-xs text-destructive">{error}</p>}
          <Button
            size="sm"
            disabled={!dirty || pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await updateLeagueRulesAction(guildId, { bench_size: b, max_starters_per_month: s });
                if (r.error) setError(r.error);
              })
            }
          >
            {pending ? "Saving…" : "Save roster"}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Actors & directors: on/off, slots per month, picks per critic. Locked once the draft starts. */
export function TalentRulesEditor({
  guildId,
  initial,
  locked,
}: {
  guildId: string;
  initial: { enabled: boolean; actor_slots: number; director_slots: number; actor_picks: number; director_picks: number };
  locked: boolean;
}) {
  const [t, setT] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(t) !== JSON.stringify(initial);
  const num = (key: keyof typeof t, max: number, label: string, rec?: number) => (
    <div className="flex items-center justify-between border-b py-2 text-sm">
      <label htmlFor={key} className={cn("text-muted-foreground", !t.enabled && "opacity-50")}>
        {label} {rec !== undefined && <Rec>{rec}</Rec>}
      </label>
      <select
        id={key}
        value={t[key] as number}
        disabled={locked || !t.enabled}
        onChange={(e) => setT({ ...t, [key]: Number(e.target.value) })}
        className="h-8 rounded-md border bg-transparent px-2 text-sm disabled:opacity-60"
      >
        {Array.from({ length: max + 1 }, (_, i) => (
          <option key={i} value={i} className="bg-background">
            {i === rec ? `${i} (recommended)` : i}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <div className="space-y-1 text-sm">
      <div className="flex items-center justify-between border-b py-2">
        <div>
          <p className="font-medium">Draft actors &amp; directors</p>
          <p className="text-xs text-muted-foreground">They score a share of their movies&apos; points. Leads and directors earn the most; co-leads a smaller share.</p>
        </div>
        <Toggle on={t.enabled} disabled={locked} onClick={() => setT({ ...t, enabled: !t.enabled })} label={`Talent ${t.enabled ? "on" : "off"}`} />
      </div>
      {num("actor_slots", 2, "Actor slots per month", 1)}
      {num("director_slots", 2, "Director slots per month", 1)}
      {num("actor_picks", 5, "Actors each critic drafts", 3)}
      {num("director_picks", 5, "Directors each critic drafts", 3)}
      <p className="pt-1 text-xs text-muted-foreground">
        {t.enabled
          ? `Adds ${t.actor_picks + t.director_picks} draft rounds. Only top-2 billed actors (and credited directors) score.`
          : "Talent is off: movies only."}
        {locked ? " Locked since the draft started." : ""}
      </p>
      {!locked && (
        <div className="flex items-center justify-end gap-3 pt-2">
          {error && <p className="text-xs text-destructive">{error}</p>}
          {saved && !dirty && <p className="text-xs text-primary">Saved.</p>}
          <Button
            size="sm"
            disabled={!dirty || pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await updateLeagueRulesAction(guildId, { talent: t });
                if (r.error) setError(r.error);
                else setSaved(true);
              })
            }
          >
            {pending ? "Saving…" : "Save talent"}
          </Button>
        </div>
      )}
    </div>
  );
}

type SwitchKey = "auto_fill" | "razzie_enabled" | "trade_bucks" | "dynasty";

/** A single league on/off setting for the commissioner (saves right away). */
export function LeagueSwitch({
  guildId,
  setting,
  label,
  description,
  initial,
  canEdit,
}: {
  guildId: string;
  setting: SwitchKey;
  label: string;
  description: string;
  initial: boolean;
  canEdit: boolean;
}) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  // Flips show instantly and taps never wait on the server: only the last choice is saved, and an
  // answer to an older tap is ignored.
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flip = () => {
    const next = !on;
    setOn(next);
    setError(null);
    const seq = ++latest.current;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const res = await updateLeagueRulesAction(guildId, { switches: { [setting]: next } });
      if (seq !== latest.current) return;
      if (res?.error) {
        setOn(!next);
        setError(res.error);
      }
    }, 250);
  };
  return (
    <div className="flex items-center gap-3 border-b py-2.5 text-sm last:border-0">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <Toggle on={on} label={label} disabled={!canEdit} onClick={canEdit ? flip : undefined} />
    </div>
  );
}
