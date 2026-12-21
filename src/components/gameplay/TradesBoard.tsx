"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeftRight, Check, X, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MiniPoster } from "@/components/gameplay/MiniPoster";
import { proposeTradeAction, respondTradeAction, cancelTradeAction, vetoTradeAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { TradeView } from "@/services/trade.service";

/** One tradeable thing: key is "movie:<id>", "actor:<id>" or "director:<id>". */
export interface TradeAsset {
  key: string;
  kind: "movie" | "actor" | "director";
  title: string;
  image: string | null;
  sub: string;
  locked: boolean;
  /** Projected points still to come. */
  proj: number;
  /** Season month it scores in (movies only). */
  month: number | null;
}

export interface TradeCritic {
  id: string;
  name: string;
  assets: TradeAsset[];
  bucks: number;
}

interface Props {
  guildId: string;
  me: string;
  isOwner: boolean;
  critics: TradeCritic[]; // everyone, including me
  trades: TradeView[];
  maxSize: number;
  bucksEnabled: boolean;
  premium?: boolean;
  initialPartner?: string;
}

const STATUS_LABEL: Record<TradeView["status"], string> = {
  proposed: "Waiting for answer",
  accepted: "Accepted · in review",
  declined: "Declined",
  cancelled: "Cancelled",
  vetoed: "Vetoed",
  completed: "Completed",
  failed: "Didn't go through",
};

export function TradesBoard({ guildId, me, isOwner, critics, trades, maxSize, bucksEnabled, premium = false, initialPartner }: Props) {
  const mine = critics.find((c) => c.id === me);
  const others = critics.filter((c) => c.id !== me);
  const [partnerId, setPartnerId] = useState<string>(others.find((o) => o.id === initialPartner)?.id ?? others[0]?.id ?? "");
  const [give, setGive] = useState<string[]>([]);
  const [get, setGet] = useState<string[]>([]);
  const [giveBucks, setGiveBucks] = useState("0");
  const [getBucks, setGetBucks] = useState("0");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const partner = others.find((c) => c.id === partnerId);

  const toggle = (list: string[], set: (v: string[]) => void, key: string) => {
    if (list.includes(key)) return set(list.filter((x) => x !== key));
    const kind = key.split(":")[0];
    if (list.filter((x) => x.startsWith(`${kind}:`)).length >= maxSize) return;
    set([...list, key]);
  };

  function run(fn: () => Promise<{ error?: string }>, ok?: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else if (ok) setNotice(ok);
    });
  }

  const gb = Math.max(0, Number(giveBucks) || 0);
  const tb = Math.max(0, Number(getBucks) || 0);
  const canSend = (give.length > 0 || gb > 0) && (get.length > 0 || tb > 0) && give.length + get.length > 0;

  function propose() {
    run(async () => {
      const r = await proposeTradeAction(guildId, partnerId, give, get, { give: gb, get: tb }, note);
      if (!r.error) {
        setGive([]);
        setGet([]);
        setGiveBucks("0");
        setGetBucks("0");
        setNote("");
      }
      return r;
    }, "Offer sent.");
  }

  const open = trades.filter((t) => t.status === "proposed" || t.status === "accepted");
  const history = trades.filter((t) => !(t.status === "proposed" || t.status === "accepted"));

  return (
    <div className="space-y-6">
      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p className="rounded-md bg-primary/10 p-3 text-sm">{notice}</p>}

      <section className="space-y-3">
        <h3 className="font-semibold">Open trades</h3>
        {open.length === 0 && <p className="text-sm text-muted-foreground">No open trades.</p>}
        {open.map((t) => (
          <TradeCard key={t.id} trade={t}>
            {t.status === "proposed" && t.recipient_id === me && (
              <>
                <Button size="sm" disabled={pending} onClick={() => run(() => respondTradeAction(guildId, t.id, true), "Accepted. It goes through in 24 hours unless the commissioner vetoes.")}>
                  <Check className="mr-1 size-3.5" /> Accept
                </Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => respondTradeAction(guildId, t.id, false))}>
                  <X className="mr-1 size-3.5" /> Decline
                </Button>
              </>
            )}
            {t.status === "proposed" && t.proposer_id === me && (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => cancelTradeAction(guildId, t.id))}>
                Cancel offer
              </Button>
            )}
            {t.status === "accepted" && isOwner && (
              <Button size="sm" variant="destructive" disabled={pending} onClick={() => confirm("Veto this trade?") && run(() => vetoTradeAction(guildId, t.id))}>
                <Ban className="mr-1 size-3.5" /> Veto
              </Button>
            )}
          </TradeCard>
        ))}
      </section>

      {mine && others.length > 0 && (
        <section className="space-y-4 rounded-xl border p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <ArrowLeftRight className="size-4" /> Propose a trade
          </h3>
          <div className="flex flex-wrap gap-2">
            {others.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setPartnerId(c.id);
                  setGet([]);
                  setGetBucks("0");
                }}
                className={cn("rounded-full border px-3 py-1 text-sm", c.id === partnerId ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <PickList title="You give" assets={mine.assets} selected={give} onToggle={(k) => toggle(give, setGive, k)} />
              {bucksEnabled && <BucksInput value={giveBucks} onChange={setGiveBucks} max={mine.bucks} label="Plus Vault Bucks" />}
            </div>
            <div className="space-y-2">
              <PickList title={`You get from ${partner?.name ?? "them"}`} assets={partner?.assets ?? []} selected={get} onToggle={(k) => toggle(get, setGet, k)} />
              {bucksEnabled && partner && <BucksInput value={getBucks} onChange={setGetBucks} max={partner.bucks} label="Plus their Vault Bucks" />}
            </div>
          </div>
          {(give.length > 0 || get.length > 0) && partner && (
            <TradeAnalyzer mine={mine.assets} theirs={partner.assets} give={give} get={get} giveBucks={gb} getBucks={tb} premium={premium} />
          )}
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note (optional)" maxLength={280} />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Movies, actors and directors (up to {maxSize} of each a side). Sides can be uneven if both rosters have room. Movies in theaters are locked.
            </p>
            <Button disabled={pending || !canSend} onClick={propose}>
              Send offer
            </Button>
          </div>
        </section>
      )}

      {history.length > 0 && (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer font-semibold">Trade history ({history.length})</summary>
          <div className="mt-3 space-y-3">
            {history.map((t) => (
              <TradeCard key={t.id} trade={t} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Basic (free): projected points each way and a verdict. Advanced (Premium): month by month, with roster holes. */
function TradeAnalyzer({
  mine,
  theirs,
  give,
  get,
  giveBucks,
  getBucks,
  premium,
}: {
  mine: TradeAsset[];
  theirs: TradeAsset[];
  give: string[];
  get: string[];
  giveBucks: number;
  getBucks: number;
  premium: boolean;
}) {
  const out = mine.filter((a) => give.includes(a.key));
  const inn = theirs.filter((a) => get.includes(a.key));
  // A Vault Buck is worth about a fifth of a projected point in this model.
  const BUCK = 0.2;
  const lose = out.reduce((n, a) => n + a.proj, 0) + giveBucks * BUCK;
  const gain = inn.reduce((n, a) => n + a.proj, 0) + getBucks * BUCK;
  const diff = gain - lose;
  const base = Math.max(lose, gain, 1);
  const verdict = diff / base > 0.1 ? { t: "You win this trade", c: "text-emerald-400" } : diff / base < -0.1 ? { t: "You lose this trade", c: "text-rose-300" } : { t: "About even", c: "text-primary" };
  const months = [...new Set([...out, ...inn].map((a) => a.month).filter((m): m is number => m !== null))].sort((a, b) => a - b);
  const have = (m: number) => mine.filter((a) => a.kind === "movie" && a.month === m).length;
  return (
    <div className="rounded-lg bg-muted/30 p-3 text-sm">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">Trade analyzer</span>
        <span className={cn("font-bold", verdict.c)}>{verdict.t}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        Projected points still to come: you give {lose.toFixed(1)}, you get {gain.toFixed(1)}
        {giveBucks || getBucks ? " (Vault Bucks included)" : ""}.
      </p>
      {premium ? (
        months.length > 0 && (
          <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
            {months.map((m) => {
              const lost = out.filter((a) => a.month === m);
              const got = inn.filter((a) => a.month === m);
              const after = have(m) - lost.length + got.length;
              const net = got.reduce((n, a) => n + a.proj, 0) - lost.reduce((n, a) => n + a.proj, 0);
              return (
                <li key={m} className="flex justify-between rounded bg-background/40 px-2 py-1">
                  <span>
                    {MONTHS[m]}
                    {after === 0 && have(m) > 0 && <span className="ml-1 text-rose-300">leaves you no movie</span>}
                  </span>
                  <span className={cn("tabular-nums", net >= 0 ? "text-emerald-400" : "text-rose-300")}>
                    {net >= 0 ? "+" : ""}
                    {net.toFixed(1)}
                  </span>
                </li>
              );
            })}
          </ul>
        )
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">
          Month-by-month impact and roster holes come with{" "}
          <Link href="/premium" className="text-amber-400 hover:underline">
            Premium
          </Link>
          .
        </p>
      )}
    </div>
  );
}

function BucksInput({ value, onChange, max, label }: { value: string; onChange: (v: string) => void; max: number; label: string }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Input type="number" min={0} max={max} value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-20" />
      <span className="text-xs text-muted-foreground">of ${max}</span>
    </label>
  );
}

function PickList({ title, assets, selected, onToggle }: { title: string; assets: TradeAsset[]; selected: string[]; onToggle: (key: string) => void }) {
  const groups = [
    { kind: "movie", label: "Movies" },
    { kind: "actor", label: "Actors" },
    { kind: "director", label: "Directors" },
  ] as const;
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <div className="max-h-80 space-y-2 overflow-y-auto rounded-lg border p-1">
        {groups.map((g) => {
          const list = assets.filter((a) => a.kind === g.kind);
          if (!list.length) return null;
          return (
            <div key={g.kind}>
              <p className="px-1.5 pt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{g.label}</p>
              <ul className="space-y-1">
                {list.map((a) => (
                  <li key={a.key}>
                    <button
                      disabled={a.locked}
                      onClick={() => onToggle(a.key)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm",
                        selected.includes(a.key) ? "bg-primary/15 ring-1 ring-primary" : "hover:bg-accent",
                        a.locked && "cursor-not-allowed opacity-50"
                      )}
                    >
                      <MiniPoster src={a.image} title={a.title} className="h-9 w-6" />
                      <span className="flex-1 truncate">{a.title}</span>
                      <span className="text-xs text-muted-foreground">{a.locked ? "Locked" : a.sub}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {assets.length === 0 && <p className="p-2 text-sm text-muted-foreground">Nothing to trade.</p>}
      </div>
    </div>
  );
}

function TradeCard({ trade, children }: { trade: TradeView; children?: React.ReactNode }) {
  const side = (critic: string, bucks: number | undefined) => (
    <>
      {trade.items
        .filter((i) => i.from_critic_id === critic)
        .map((i) => (
          <p key={i.key} className="truncate">
            {i.title}
            {i.kind !== "movie" && <span className="ml-1 text-xs capitalize text-muted-foreground">({i.kind})</span>}
          </p>
        ))}
      {!!bucks && <p className="text-primary">${bucks} Vault Bucks</p>}
    </>
  );
  return (
    <div className="rounded-lg border p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <strong>{trade.proposer_name}</strong> ↔ <strong>{trade.recipient_name}</strong>
        </p>
        <Badge variant={trade.status === "completed" ? "default" : "secondary"}>{STATUS_LABEL[trade.status]}</Badge>
      </div>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">{trade.proposer_name} gives</p>
          {side(trade.proposer_id, trade.bucks_from_proposer)}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{trade.recipient_name} gives</p>
          {side(trade.recipient_id, trade.bucks_from_recipient)}
        </div>
      </div>
      {trade.note && <p className="mt-2 text-xs italic text-muted-foreground">“{trade.note}”</p>}
      {trade.status === "accepted" && trade.executes_at && (
        <p className="mt-2 text-xs text-muted-foreground">
          Goes through {new Date(trade.executes_at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })} unless vetoed.
        </p>
      )}
      {trade.status === "failed" && trade.fail_reason && <p className="mt-2 text-xs text-destructive">{trade.fail_reason}</p>}
      {children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
