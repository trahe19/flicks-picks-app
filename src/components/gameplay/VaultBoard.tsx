"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Gavel, X, Search, Wallet, Sparkles, User, Clapperboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { placeBidAction, cancelBidAction, placeTalentBidAction, dropTalentAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { VaultView, VaultMovie } from "@/services/vault.service";
import type { TalentVaultView, VaultTalent } from "@/services/talent-vault.service";
import type { MovieWithStats } from "@/types";
import { MONTH_NAMES } from "@/utils/season";
import { cn } from "@/lib/utils";

interface Props {
  guildId: string;
  view: VaultView;
  talent: TalentVaultView;
  /** Projected FlicksPoints by movie id. */
  projections: Record<string, number>;
  /** Projected FlicksPoints by "role:person_id". */
  talentProj: Record<string, number>;
  /** Open on one kind (from an open actor/director slot on My Team). */
  initialKind?: Kind;
  myMovies: Array<{ movie: MovieWithStats; locked: boolean }>;
  draftDone: boolean;
  initialQuery?: string;
  /** Open filtered to one month (from an open slot on My Team). */
  initialMonth?: number;
  /** A practice season's date: movie pages open as of then, with results it hasn't reached hidden. */
  asOf?: string;
}

type Kind = "all" | "movie" | "actor" | "director";
type Sort = "proj" | "date" | "name";
type Row =
  | { kind: "movie"; key: string; vm: VaultMovie; name: string; proj: number; months: number[]; date: string }
  | { kind: "actor" | "director"; key: string; p: VaultTalent; name: string; proj: number; months: number[]; date: string };

const monthOf = (d: string | null | undefined) => (d ? Number(d.slice(5, 7)) : 0);

export function VaultBoard({ guildId, view, talent, projections, talentProj, initialKind, myMovies, draftDone, initialQuery = "", initialMonth, asOf }: Props) {
  const asOfQ = asOf ? `?asOf=${asOf}` : "";
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [target, setTarget] = useState<VaultMovie | null>(null);
  const [amount, setAmount] = useState("0");
  const [dropId, setDropId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [monthFilter, setMonthFilter] = useState<"all" | "gaps" | number>(initialMonth ?? (view.emptyMonths.length ? "gaps" : "all"));
  const talentOn = talent.enabled && draftDone;
  const [kind, setKind] = useState<Kind>(talentOn && initialKind ? initialKind : "all");
  const [sort, setSort] = useState<Sort>("proj");
  const [tTarget, setTTarget] = useState<VaultTalent | null>(null);
  const [tDrop, setTDrop] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const left = view.budget - view.spent;
  const full = view.rosterCount >= view.rosterLimit;
  const droppable = myMovies.filter((m) => !m.locked);
  const runDate = new Date(`${view.nextBidRun}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric", timeZone: "UTC",
  });

  // One list: movies, actors and directors, each with projected FlicksPoints.
  const rows: Row[] = [
    ...view.movies.map((vm): Row => ({ kind: "movie", key: vm.movie.id, vm, name: vm.movie.title, proj: projections[vm.movie.id] ?? 0, months: [vm.month], date: vm.movie.release_date ?? "" })),
    ...(talentOn
      ? talent.people.map((p): Row => ({
          kind: p.role,
          key: `${p.role}:${p.person_id}`,
          p,
          name: p.name,
          proj: talentProj[`${p.role}:${p.person_id}`] ?? 0,
          months: [...new Set(p.credits.map((c) => monthOf(c.release_date)))],
          date: p.next.release_date,
        }))
      : []),
  ];
  const months = [...new Set(rows.flatMap((r) => r.months))].filter(Boolean).sort((a, b) => a - b);
  const counts = { all: rows.length, movie: 0, actor: 0, director: 0 } as Record<Kind, number>;
  for (const r of rows) counts[r.kind]++;
  const shown = rows
    .filter((r) => kind === "all" || r.kind === kind)
    .filter((r) => (monthFilter === "all" ? true : monthFilter === "gaps" ? r.months.some((m) => view.emptyMonths.includes(m)) : r.months.includes(monthFilter)))
    .sort((a, b) => (sort === "proj" ? b.proj - a.proj : sort === "date" ? a.date.localeCompare(b.date) : a.name.localeCompare(b.name)));

  const mineOfRole = tTarget ? talent.mine.filter((m) => m.role === tTarget.role) : [];
  const roleFull = tTarget ? mineOfRole.filter((m) => !m.banked).length >= talent.limits[tTarget.role] : false;
  function openTalent(p: VaultTalent) {
    setError(null);
    setTTarget(p);
    setAmount(String(p.myBid ?? 0));
    setTDrop("");
  }
  function submitTalent() {
    if (!tTarget) return;
    setError(null);
    startTransition(async () => {
      const r = await placeTalentBidAction(guildId, tTarget.role, tTarget.person_id, Number(amount), tDrop || null);
      if (r.error) setError(r.error);
      else {
        setTTarget(null);
        setNotice("Bid placed. It settles Wednesday.");
      }
    });
  }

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

      {notice && <p className="rounded-md bg-primary/10 p-2 text-sm">{notice}</p>}
      {(view.myBids.length > 0 || (talentOn && talent.myBids.length > 0)) && (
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
            {talentOn &&
              talent.myBids.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    <strong>${b.amount}</strong> on <strong>{b.name}</strong> <span className="text-muted-foreground">({b.role})</span>
                    {b.drop && <> · drop {b.drop}</>}
                  </span>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => startTransition(async () => { await cancelBidAction(guildId, b.id); })}>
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
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={talentOn ? "Search movies and people" : "Search movies"} className="max-w-xs" />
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        {talentOn ? (
          <div className="flex flex-wrap gap-1.5">
            {(["all", "movie", "actor", "director"] as const).map((k) => (
              <FilterChip key={k} active={kind === k} onClick={() => setKind(k)}>
                {k === "all" ? "All" : k === "movie" ? "Movies" : k === "actor" ? "Actors" : "Directors"}
                <span className="ml-1 opacity-70">{counts[k]}</span>
              </FilterChip>
            ))}
          </div>
        ) : (
          <span />
        )}
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-8 rounded-md border border-white/15 bg-transparent px-2 text-xs text-foreground">
            <option value="proj" className="bg-background">Projected points</option>
            <option value="date" className="bg-background">Release date</option>
            <option value="name" className="bg-background">Name</option>
          </select>
        </label>
      </div>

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
        <p className="py-8 text-center text-sm text-muted-foreground">Nothing matches.</p>
      ) : (
        <ul className="grid gap-x-8 md:grid-cols-2">
          {shown.map((row) =>
            row.kind === "movie" ? (
              <li key={row.key} className="flex items-center gap-3 border-b border-white/8 py-2">
                <MiniPoster src={row.vm.movie.poster_url} title={row.vm.movie.title} />
                <div className="min-w-0 flex-1">
                  <Link href={`/movies/${row.vm.movie.id}${asOfQ}`} className="block truncate text-sm font-medium hover:underline">
                    {row.vm.movie.title}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    Movie · opens {formatRelease(row.vm.movie.release_date)}
                    {row.vm.fillsEmptyMonth && <span className="text-amber-500"> · fills your empty month</span>}
                  </p>
                </div>
                <Proj value={row.proj} />
                <Button size="sm" variant={row.vm.myBid !== null ? "outline" : "default"} disabled={!draftDone || pending} onClick={() => open(row.vm)}>
                  <Gavel className="mr-1 size-3.5" /> {row.vm.myBid !== null ? `$${row.vm.myBid}` : "Bid"}
                </Button>
              </li>
            ) : (
              <li key={row.key} className="flex items-center gap-3 border-b border-white/8 py-2">
                {row.p.profile_url ? (
                  <MiniPoster src={row.p.profile_url} title={row.p.name} className="size-10 rounded-full" />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/8">
                    {row.kind === "actor" ? <User className="size-4 text-primary" /> : <Clapperboard className="size-4 text-primary" />}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Link href={`/talent/${row.p.person_id}`} className="block truncate text-sm font-medium hover:underline">
                    {row.p.name}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    <span className="eyebrow mr-1 text-[10px] text-primary">{row.kind}</span>
                    {row.p.credits
                      .slice()
                      .sort((x, y) => x.release_date.localeCompare(y.release_date))
                      .map((c) => `${c.title} · ${formatRelease(c.release_date)}`)
                      .join(" / ")}
                  </p>
                </div>
                <Proj value={row.proj} />
                <Button size="sm" variant={row.p.myBid !== null ? "outline" : "default"} disabled={!draftDone || pending} onClick={() => openTalent(row.p)}>
                  <Gavel className="mr-1 size-3.5" /> {row.p.myBid !== null ? `$${row.p.myBid}` : "Bid"}
                </Button>
              </li>
            ),
          )}
        </ul>
      )}

      {talentOn && talent.mine.length > 0 && (
        <details className="rounded-xl border p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Your actors &amp; directors</summary>
          <p className="mt-1 text-xs text-muted-foreground">
            Actors {talent.mine.filter((m) => m.role === "actor" && !m.banked).length} of {talent.limits.actor} · Directors{" "}
            {talent.mine.filter((m) => m.role === "director" && !m.banked).length} of {talent.limits.director}. Finished ones don&apos;t take a spot.
          </p>
          <ul className="mt-2 space-y-1">
            {talent.mine.map((m) => (
              <li key={`${m.role}:${m.person_id}`} className="flex items-center justify-between gap-2">
                <span className="truncate">
                  {m.name} <span className="text-xs text-muted-foreground">({m.role}{m.banked ? ", finished" : ""})</span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    confirm(`Drop ${m.name}?`) &&
                    startTransition(async () => {
                      const r = await dropTalentAction(guildId, m.role, m.person_id);
                      if (r.error) setError(r.error);
                      else setNotice(`${m.name} dropped.`);
                    })
                  }
                >
                  Drop
                </Button>
              </li>
            ))}
          </ul>
        </details>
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
                <Proj value={projections[vm.movie.id] ?? 0} />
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

      <Dialog open={!!tTarget} onOpenChange={(o) => !o && setTTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Bid on {tTarget?.name}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {tTarget?.role === "actor" ? "Actor" : "Director"} · projected {(tTarget ? talentProj[`${tTarget.role}:${tTarget.person_id}`] ?? 0 : 0).toFixed(1)} FlicksPoints from{" "}
            {tTarget?.credits.map((c) => c.title).join(", ")}. Blind bid, settled {runDate}. You only pay if you win.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="tbid-amount">Your bid (you have ${left})</Label>
            <Input id="tbid-amount" type="number" min={0} max={left} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          {(roleFull || mineOfRole.length > 0) && (
            <div className="space-y-1.5">
              <Label>{roleFull ? `Drop if you win (required — your ${tTarget?.role}s are full)` : "Drop if you win (optional)"}</Label>
              <select value={tDrop} onChange={(e) => setTDrop(e.target.value)} className="h-9 w-full rounded-md border border-white/15 bg-transparent px-2 text-sm">
                <option value="" className="bg-background">{roleFull ? "Pick one to drop" : "Don't drop anyone"}</option>
                {mineOfRole.map((m) => (
                  <option key={m.person_id} value={m.person_id} className="bg-background">
                    Drop {m.name}
                    {m.banked ? " (finished)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
          <Button disabled={pending || (roleFull && !tDrop)} onClick={submitTalent}>
            Place bid
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Proj({ value }: { value: number }) {
  return (
    <span className="w-14 shrink-0 text-right">
      <span className="num block text-lg leading-none text-primary">{value.toFixed(1)}</span>
      <span className="eyebrow text-[9px] text-muted-foreground">proj</span>
    </span>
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
