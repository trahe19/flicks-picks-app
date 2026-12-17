"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Lock, Plus, Hand, X, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { addFreeAgentAction, claimWaiverAction, cancelClaimAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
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
  const [tab, setTab] = useState<"free" | "waivers">("free");
  const [target, setTarget] = useState<{ vm: VaultMovie; mode: "add" | "claim" } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const full = view.rosterCount >= view.rosterLimit;
  const droppable = myMovies.filter((m) => !m.locked);
  const waiverDate = new Date(`${view.nextWaiverRun}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric", timeZone: "UTC",
  });

  function submit(dropId: string | null) {
    if (!target) return;
    setError(null);
    startTransition(async () => {
      const fn = target.mode === "add" ? addFreeAgentAction : claimWaiverAction;
      const r = await fn(guildId, target.vm.movie.id, dropId);
      if (r.error) setError(r.error);
      else setTarget(null);
    });
  }

  function start(vm: VaultMovie, mode: "add" | "claim") {
    setError(null);
    if (!full && mode === "add") {
      // Room on the roster: add straight away.
      startTransition(async () => {
        const r = await addFreeAgentAction(guildId, vm.movie.id, null);
        if (r.error) setError(r.error);
      });
      return;
    }
    setTarget({ vm, mode });
  }

  const list = tab === "free" ? view.freeAgents : view.waivers;

  return (
    <div className="space-y-5">
      {!draftDone && (
        <div className="rounded-lg border bg-muted/40 p-3 text-sm">The Vault opens after your guild&apos;s draft.</div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="secondary">
          Your roster: {view.rosterCount}/{view.rosterLimit}
        </Badge>
        <span className="text-muted-foreground">Next waiver run: {waiverDate}</span>
      </div>

      {view.myClaims.length > 0 && (
        <section className="rounded-xl border p-4">
          <h3 className="mb-2 font-semibold">Your waiver claims</h3>
          <ul className="space-y-2">
            {view.myClaims.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  Add <strong>{c.add?.title ?? "movie"}</strong>
                  {c.drop && (
                    <>
                      {" "}· drop <strong>{c.drop.title}</strong>
                    </>
                  )}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => startTransition(async () => { await cancelClaimAction(guildId, c.id); })}
                >
                  <X className="mr-1 size-3.5" /> Cancel
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border p-0.5">
          {(["free", "waivers"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {t === "free" ? `Free agents (${view.freeAgents.length})` : `On waivers (${view.waivers.length})`}
            </button>
          ))}
        </div>
        <form
          className="flex flex-1 items-center gap-2"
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
      </div>

      {error && !target && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {tab === "free" ? "No free agents match." : "Nothing on waivers right now. Dropped movies show up here until the next waiver run."}
        </p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {list.map((vm) => (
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
              ) : vm.onWaivers ? (
                <Button size="sm" variant="outline" disabled={!draftDone || pending || vm.myClaim} onClick={() => start(vm, "claim")}>
                  <Hand className="mr-1 size-3.5" /> {vm.myClaim ? "Claimed" : "Claim"}
                </Button>
              ) : (
                <Button size="sm" disabled={!draftDone || pending} onClick={() => start(vm, "add")}>
                  <Plus className="mr-1 size-3.5" /> Add
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {target?.mode === "claim" ? "Claim" : "Add"} {target?.vm.movie.title}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {target?.mode === "claim"
              ? `Claims are decided on ${waiverDate}. The critic lowest in the standings gets first pick.`
              : "Your roster is full — pick a movie to drop."}
          </p>
          {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {target?.mode === "claim" && !full && (
              <button
                onClick={() => submit(null)}
                disabled={pending}
                className="w-full rounded-md border p-2 text-left text-sm font-medium hover:bg-accent"
              >
                Don&apos;t drop anyone (I have room)
              </button>
            )}
            {droppable.map(({ movie }) => (
              <button
                key={movie.id}
                onClick={() => submit(movie.id)}
                disabled={pending}
                className="flex w-full items-center gap-3 rounded-md p-2 text-left text-sm hover:bg-accent"
              >
                <MiniPoster src={movie.poster_url} title={movie.title} className="h-10 w-7" />
                <span className="flex-1 truncate">Drop {movie.title}</span>
                <span className="text-xs text-muted-foreground">{formatRelease(movie.release_date)}</span>
              </button>
            ))}
            {droppable.length === 0 && <p className="text-sm text-muted-foreground">All your movies are locked right now.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
