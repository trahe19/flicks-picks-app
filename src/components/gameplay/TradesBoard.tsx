"use client";

import { useState, useTransition } from "react";
import { ArrowLeftRight, Check, X, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import {
  proposeTradeAction,
  respondTradeAction,
  cancelTradeAction,
  vetoTradeAction,
} from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { TradeView } from "@/services/trade.service";

export interface TradeRosterMovie {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  locked: boolean;
}

export interface TradeCritic {
  id: string;
  name: string;
  movies: TradeRosterMovie[];
}

interface Props {
  guildId: string;
  me: string;
  isOwner: boolean;
  critics: TradeCritic[]; // everyone, including me
  trades: TradeView[];
  maxSize: number;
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

export function TradesBoard({ guildId, me, isOwner, critics, trades, maxSize, initialPartner }: Props) {
  const mine = critics.find((c) => c.id === me);
  const others = critics.filter((c) => c.id !== me);
  const [partnerId, setPartnerId] = useState<string>(others.find((o) => o.id === initialPartner)?.id ?? others[0]?.id ?? "");
  const [give, setGive] = useState<string[]>([]);
  const [get, setGet] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const partner = others.find((c) => c.id === partnerId);

  const toggle = (list: string[], set: (v: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : list.length >= maxSize ? list : [...list, id]);

  function run(fn: () => Promise<{ error?: string }>, ok?: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else if (ok) setNotice(ok);
    });
  }

  function propose() {
    run(async () => {
      const r = await proposeTradeAction(guildId, partnerId, give, get, note);
      if (!r.error) {
        setGive([]);
        setGet([]);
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
                <Button size="sm" disabled={pending} onClick={() => run(() => respondTradeAction(guildId, t.id, true), "Accepted. It goes through in 24 hours unless the owner vetoes.")}>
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
                }}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  c.id === partnerId ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <PickList title="You give" movies={mine.movies} selected={give} onToggle={(id) => toggle(give, setGive, id)} />
            <PickList title={`You get from ${partner?.name ?? "them"}`} movies={partner?.movies ?? []} selected={get} onToggle={(id) => toggle(get, setGet, id)} />
          </div>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note (optional)" maxLength={280} />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Same number of movies each side (up to {maxSize}). Movies in theaters are locked.
            </p>
            <Button disabled={pending || !give.length || give.length !== get.length} onClick={propose}>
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

function PickList({
  title,
  movies,
  selected,
  onToggle,
}: {
  title: string;
  movies: TradeRosterMovie[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg border p-1">
        {movies.map((m) => (
          <li key={m.id}>
            <button
              disabled={m.locked}
              onClick={() => onToggle(m.id)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm",
                selected.includes(m.id) ? "bg-primary/15 ring-1 ring-primary" : "hover:bg-accent",
                m.locked && "cursor-not-allowed opacity-50"
              )}
            >
              <MiniPoster src={m.poster_url} title={m.title} className="h-9 w-6" />
              <span className="flex-1 truncate">{m.title}</span>
              <span className="text-xs text-muted-foreground">{m.locked ? "Locked" : formatRelease(m.release_date)}</span>
            </button>
          </li>
        ))}
        {movies.length === 0 && <li className="p-2 text-sm text-muted-foreground">No movies.</li>}
      </ul>
    </div>
  );
}

function TradeCard({ trade, children }: { trade: TradeView; children?: React.ReactNode }) {
  const fromProposer = trade.items.filter((i) => i.from_critic_id === trade.proposer_id);
  const fromRecipient = trade.items.filter((i) => i.from_critic_id === trade.recipient_id);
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
          {fromProposer.map((i) => <p key={i.movie_id} className="truncate">{i.title}</p>)}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{trade.recipient_name} gives</p>
          {fromRecipient.map((i) => <p key={i.movie_id} className="truncate">{i.title}</p>)}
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
