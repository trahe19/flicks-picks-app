"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Gavel, X, Search, Wallet, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { placeBidAction, cancelBidAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { VaultView, VaultMovie } from "@/services/vault.service";
import type { MovieWithStats } from "@/types";
import { MONTH_NAMES } from "@/utils/season";
import { cn } from "@/lib/utils";

interface Props {
  guildId: string;
  view: VaultView;
  myMovies: Array<{ movie: MovieWithStats; locked: boolean }>;
  draftDone: boolean;
  initialQuery?: string;
  /** Open filtered to one month (from an open slot on My Team). */
  initialMonth?: number;
  /** A practice season's date: movie pages open as of then, with results it hasn't reached hidden. */
  asOf?: string;
}

export function VaultBoard({ guildId, view, myMovies, draftDone, initialQuery = "", initialMonth, asOf }: Props) {
  const asOfQ = asOf ? `?asOf=${asOf}` : "";
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [target, setTarget] = useState<VaultMovie | null>(null);
  const [amount, setAmount] = useState("0");
  const [dropId, setDropId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [monthFilter, setMonthFilter] = useState<"all" | "gaps" | number>(initialMonth ?? (view.emptyMonths.length ? "gaps" : "all"));

  const left = view.budget - view.spent;
  const full = view.rosterCount >= view.rosterLimit;
  const droppable = myMovies.filter((m) => !m.locked);
  const runDate = new Date(`${view.nextBidRun}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric", timeZone: "UTC",
  });

  const months = [...new Set(view.movies.map((m) => m.month))].sort((a, b) => a - b);
  const shown = view.movies.filter((m) =>
    monthFilter === "all" ? true : monthFilter === "gaps" ? m.fillsEmptyMonth : m.month === monthFilter
  );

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

      {view.emptyMonths.length > 0 && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          You have no movies for <strong>{view.emptyMonths.map((m) => MONTH_NAMES[m - 1]).join(", ")}</strong>. Those
          months score zero unless you add one.
        </p>
      )}

      {(months.length > 1 || view.emptyMonths.length > 0) && (
      <div className="flex flex-wrap gap-1.5">
        {view.emptyMonths.length > 0 && (
          <FilterChip active={monthFilter === "gaps"} onClick={() => setMonthFilter("gaps")}>
            <Sparkles className="mr-1 size-3.5" /> Fills my empty months
          </FilterChip>
        )}
        <FilterChip active={monthFilter === "all"} onClick={() => setMonthFilter("all")}>
          All
        </FilterChip>
        {months.map((m) => (
          <FilterChip key={m} active={monthFilter === m} onClick={() => setMonthFilter(m)}>
            {MONTH_NAMES[m - 1].slice(0, 3)}
          </FilterChip>
        ))}
      </div>
      )}

      {shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No movies match.</p>
      ) : (
        <ul className="grid gap-x-8 md:grid-cols-2">
          {shown.map((vm) => (
            <li
              key={vm.movie.id}
              className="flex items-center gap-3 border-b border-white/8 py-2"
            >
              <MiniPoster src={vm.movie.poster_url} title={vm.movie.title} />
              <div className="min-w-0 flex-1">
                <Link href={`/movies/${vm.movie.id}${asOfQ}`} className="block truncate text-sm font-medium hover:underline">
                  {vm.movie.title}
                </Link>
                <p className="text-xs text-muted-foreground">
                  Opens {formatRelease(vm.movie.release_date)}
                  {vm.fillsEmptyMonth && <span className="text-amber-500"> · fills your empty month</span>}
                </p>
              </div>
              <Button size="sm" variant={vm.myBid !== null ? "outline" : "default"} disabled={!draftDone || pending} onClick={() => open(vm)}>
                <Gavel className="mr-1 size-3.5" /> {vm.myBid !== null ? `Bid $${vm.myBid}` : "Bid"}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {view.futures.length > 0 && (
        <section className="space-y-2 pt-4">
          <h3 className="font-semibold">Future spot: next season</h3>
          <p className="text-xs text-muted-foreground">
            {view.hasFuture
              ? "You already hold a future movie. To swap, bid here and pick your current one as the drop."
              : "Dynasty: one bench spot can hold a movie from next season. It takes the spot now, scores nothing this season, and joins your roster when next season starts. A release delay is your risk."}
          </p>
          <ul className="grid gap-x-8 md:grid-cols-2">
            {view.futures.map((vm) => (
              <li key={vm.movie.id} className="flex items-center gap-3 border-b border-white/8 py-2">
                <MiniPoster src={vm.movie.poster_url} title={vm.movie.title} />
                <div className="min-w-0 flex-1">
                  <Link href={`/movies/${vm.movie.id}${asOfQ}`} className="block truncate text-sm font-medium hover:underline">
                    {vm.movie.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">Opens {formatRelease(vm.movie.release_date)}</p>
                </div>
                <Button size="sm" variant={vm.myBid !== null ? "outline" : "default"} disabled={!draftDone || pending} onClick={() => open(vm)}>
                  <Gavel className="mr-1 size-3.5" /> {vm.myBid !== null ? `Bid $${vm.myBid}` : "Bid"}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.recent.length > 0 && (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer font-semibold">Recent Vault claims</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {view.recent.map((r, i) => (
              <li key={i}>
                <strong>{r.critic}</strong> claimed {r.title} for ${r.amount}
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
            Blind bid, settled {runDate} early morning. Highest bid wins; ties go to the critic lower in the standings. You only pay
            if you win, and you can change or cancel your bid until then. Movies you win join your team in time to start.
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

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
