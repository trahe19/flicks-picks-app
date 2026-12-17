"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Lock, Gavel, X, Search, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { placeBidAction, cancelBidAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { VaultView, VaultMovie } from "@/services/vault.service";
import type { MovieWithStats } from "@/types";

interface Props {
  guildId: string;
  view: VaultView;
  myMovies: Array<{ movie: MovieWithStats; locked: boolean }>;
  draftDone: boolean;
  initialQuery?: string;
}

export function VaultBoard({ guildId, view, myMovies, draftDone, initialQuery = "" }: Props) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [target, setTarget] = useState<VaultMovie | null>(null);
  const [amount, setAmount] = useState("0");
  const [dropId, setDropId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const left = view.budget - view.spent;
  const full = view.rosterCount >= view.rosterLimit;
  const droppable = myMovies.filter((m) => !m.locked);
  const runDate = new Date(`${view.nextBidRun}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric", timeZone: "UTC",
  });

  function open(vm: VaultMovie) {
    setError(null);
    setTarget(vm);
    setAmount(String(vm.myBid ?? 0));
    setDropId("");
  }

  function submit() {
    if (!target) return;
    setError(null);
    startTransition(async () => {
      const r = await placeBidAction(guildId, target.movie.id, Number(amount), dropId || null);
      if (r.error) setError(r.error);
      else setTarget(null);
    });
  }

  return (
    <div className="space-y-5">
      {!draftDone && <div className="rounded-lg border bg-muted/40 p-3 text-sm">The Vault opens after your guild&apos;s draft.</div>}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge className="gap-1">
          <Wallet className="size-3.5" /> ${left} of ${view.budget} Vault Bucks left
        </Badge>
        <Badge variant="secondary">
          Roster {view.rosterCount}/{view.rosterLimit}
        </Badge>
        <span className="text-muted-foreground">Bids settle {runDate}</span>
      </div>

      {view.myBids.length > 0 && (
        <section className="rounded-xl border p-4">
          <h3 className="mb-2 font-semibold">Your bids (only you can see these)</h3>
          <ul className="space-y-2">
            {view.myBids.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  <strong>${b.amount}</strong> on <strong>{b.add?.title ?? "movie"}</strong>
                  {b.drop && <> · drop {b.drop.title}</>}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => startTransition(async () => { await cancelBidAction(guildId, b.id); })}
                >
                  <X className="mr-1 size-3.5" /> Cancel
                </Button>
              </li>
            ))}
          </ul>
          {view.pendingTotal > left && (
            <p className="mt-2 text-xs text-amber-500">
              Your bids add up to more than you have. Bids are settled highest first, and any you can&apos;t afford by then are skipped.
            </p>
          )}
        </section>
      )}

      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/guilds/${guildId}/vault${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
        }}
      >
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search movies" className="max-w-xs" />
        <Button type="submit" size="icon" variant="outline" aria-label="Search">
          <Search className="size-4" />
        </Button>
      </form>

      {view.movies.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No movies match.</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {view.movies.map((vm) => (
            <li key={vm.movie.id} className="flex items-center gap-3 rounded-lg border p-2">
              <MiniPoster src={vm.movie.poster_url} title={vm.movie.title} />
              <div className="min-w-0 flex-1">
                <Link href={`/movies/${vm.movie.id}`} className="block truncate text-sm font-medium hover:underline">
                  {vm.movie.title}
                </Link>
                <p className="text-xs text-muted-foreground">{formatRelease(vm.movie.release_date)}</p>
              </div>
              {vm.locked ? (
                <span className="flex items-center gap-1 text-xs text-muted-foreground" title="In theaters — unlocks once its month is final">
                  <Lock className="size-3.5" /> Locked
                </span>
              ) : (
                <Button size="sm" variant={vm.myBid !== null ? "outline" : "default"} disabled={!draftDone || pending} onClick={() => open(vm)}>
                  <Gavel className="mr-1 size-3.5" /> {vm.myBid !== null ? `Bid $${vm.myBid}` : "Bid"}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {view.recent.length > 0 && (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer font-semibold">Recent Vault wins</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {view.recent.map((r, i) => (
              <li key={i}>
                <strong>{r.critic}</strong> won {r.title} for ${r.amount}
              </li>
            ))}
          </ul>
        </details>
      )}

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Bid on {target?.movie.title}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Blind bid, settled {runDate}. Highest bid wins; ties go to the critic lower in the standings. You only pay if you win.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="bid-amount">Your bid (you have ${left})</Label>
            <Input id="bid-amount" type="number" min={0} max={left} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{full ? "Drop if you win (required — your roster is full)" : "Drop if you win (optional)"}</Label>
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-1">
              {!full && (
                <button
                  onClick={() => setDropId("")}
                  className={`w-full rounded-md p-2 text-left text-sm ${dropId === "" ? "bg-primary/15 ring-1 ring-primary" : "hover:bg-accent"}`}
                >
                  Don&apos;t drop anyone
                </button>
              )}
              {droppable.map(({ movie }) => (
                <button
                  key={movie.id}
                  onClick={() => setDropId(movie.id)}
                  className={`flex w-full items-center gap-3 rounded-md p-2 text-left text-sm ${dropId === movie.id ? "bg-primary/15 ring-1 ring-primary" : "hover:bg-accent"}`}
                >
                  <MiniPoster src={movie.poster_url} title={movie.title} className="h-10 w-7" />
                  <span className="flex-1 truncate">{movie.title}</span>
                  <span className="text-xs text-muted-foreground">{formatRelease(movie.release_date)}</span>
                </button>
              ))}
            </div>
          </div>
          {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
          <Button disabled={pending || (full && !dropId)} onClick={submit}>
            Place bid
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
