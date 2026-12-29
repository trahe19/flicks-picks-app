"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { cn } from "@/lib/utils";
import { cancelBidAction, dropTalentAction, placeTalentBidAction } from "@/app/(app)/guilds/[guildId]/gameplay-actions";
import type { TalentVaultView, VaultTalent } from "@/services/talent-vault.service";

/** Actors and directors nobody owns who still have a scoring movie to open this season. */
export function TalentVault({ guildId, view, bucksLeft }: { guildId: string; view: TalentVaultView; bucksLeft: number }) {
  const [role, setRole] = useState<"actor" | "director">("actor");
  const [target, setTarget] = useState<VaultTalent | null>(null);
  const [amount, setAmount] = useState("0");
  const [drop, setDrop] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!view.enabled) return null;

  const mineOfRole = view.mine.filter((m) => m.role === role);
  const activeCount = mineOfRole.filter((m) => !m.banked).length;
  const full = activeCount >= view.limits[role];
  const list = view.people.filter((p) => p.role === role);

  const act = (fn: () => Promise<{ error?: string }>, ok: string) => {
    setError(null);
    setNotice(null);
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else {
        setNotice(ok);
        setTarget(null);
      }
    });
  };

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Actors & directors</h3>
        <div className="flex gap-1">
          {(["actor", "director"] as const).map((r) => (
            <button
              key={r}
              onClick={() => {
                setRole(r);
                setTarget(null);
              }}
              className={cn("rounded-full border px-3 py-1 text-xs capitalize", r === role ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}
            >
              {r}s
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Only talent with a movie still to open this season is listed. Your {role}s: {activeCount} of {view.limits[role]}
        {mineOfRole.some((m) => m.banked) ? " (finished ones don't take a spot)" : ""}.
      </p>
      {activeCount > view.limits[role] && (
        <p className="border-l-2 border-primary pl-3 text-sm">
          You have {activeCount} {role}s and the limit is {view.limits[role]} (your rookie put you over). Drop {activeCount - view.limits[role]} below to make room.
        </p>
      )}
      {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
      {notice && <p className="rounded-md bg-primary/10 p-2 text-sm">{notice}</p>}

      {view.myBids.length > 0 && (
        <ul className="space-y-1 text-sm">
          {view.myBids.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1">
              <span className="truncate">
                ${b.amount} on {b.name}
                {b.drop ? ` · drop ${b.drop}` : ""}
              </span>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => cancelBidAction(guildId, b.id), "Bid cancelled.")}>
                Cancel
              </Button>
            </li>
          ))}
        </ul>
      )}

      {target && (
        <div className="space-y-2 rounded-lg border border-primary/40 p-3 text-sm">
          <p>
            Bid on <strong>{target.name}</strong> (next: {target.next.title}, {formatRelease(target.next.release_date)})
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="number" min={0} max={bucksLeft} value={amount} onChange={(e) => setAmount(e.target.value)} className="w-24" />
            <span className="text-xs text-muted-foreground">${bucksLeft} left</span>
            {(full || mineOfRole.length > 0) && (
              <select value={drop} onChange={(e) => setDrop(e.target.value)} className="rounded border bg-transparent px-2 py-1 text-sm">
                <option value="">{full ? "Pick one to drop" : "Don't drop anyone"}</option>
                {mineOfRole.map((m) => (
                  <option key={m.person_id} value={m.person_id}>
                    Drop {m.name}
                    {m.banked ? " (finished)" : ""}
                  </option>
                ))}
              </select>
            )}
            <Button
              size="sm"
              disabled={pending || (full && !drop)}
              onClick={() => act(() => placeTalentBidAction(guildId, target.role, target.person_id, Number(amount), drop || null), "Bid placed. It settles Wednesday.")}
            >
              Place bid
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setTarget(null)}>
              Close
            </Button>
          </div>
        </div>
      )}

      <ul className="grid max-h-96 gap-1 overflow-y-auto sm:grid-cols-2">
        {list.map((p) => (
          <li key={`${p.role}:${p.person_id}`}>
            <button
              onClick={() => {
                setTarget(p);
                setAmount(String(p.myBid ?? 0));
                setDrop("");
              }}
              className="flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm hover:bg-accent"
            >
              <MiniPoster src={p.profile_url} title={p.name} className="h-9 w-7" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {p.next.title} · {formatRelease(p.next.release_date)}
                  {p.movies > 1 ? ` · +${p.movies - 1} more` : ""}
                </span>
              </span>
              {p.myBid !== null && <span className="text-xs text-primary">${p.myBid}</span>}
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="p-2 text-sm text-muted-foreground">Nobody available right now.</li>}
      </ul>

      {mineOfRole.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-muted-foreground">Drop one of your {role}s now</summary>
          <ul className="mt-2 space-y-1">
            {mineOfRole.map((m) => (
              <li key={m.person_id} className="flex items-center justify-between">
                <span>
                  {m.name}
                  {m.banked && <span className="ml-1 text-xs text-muted-foreground">(finished)</span>}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => confirm(`Drop ${m.name}?`) && act(() => dropTalentAction(guildId, m.role, m.person_id), `${m.name} dropped.`)}
                >
                  Drop
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
