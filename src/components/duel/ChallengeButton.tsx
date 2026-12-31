"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Swords, Loader2 } from "lucide-react";
import { PeoplePicker } from "@/components/people/PeoplePicker";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { challengeAction, challengeListAction } from "@/app/actions/duel";
import { DUEL_GAME_LABEL, maxPlayers, type ChallengePerson, type DuelGame } from "@/utils/duel";

/** "Challenge friends": search the people you follow and pick up to 7 Premium players (3 for GOAT Draft); you host and start when they're in. */
export function ChallengeButton({ game }: { game: DuelGame }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<{ signedIn: boolean; premium: boolean; friends: ChallengePerson[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const room = maxPlayers(game) - 1;
  const [, start] = useTransition();

  const [failed, setFailed] = useState(false);
  // Fetch who you can challenge as soon as the page is up, so the list is already there when you
  // tap. Opening again shows what we have right away and refreshes quietly behind it.
  const have = useRef(false);
  useEffect(() => {
    let live = true;
    challengeListAction()
      .then((r) => {
        if (!live) return;
        have.current = true;
        setInfo(r);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const load = () => {
    setFailed(false);
    if (have.current) {
      challengeListAction().then((r) => setInfo(r)).catch(() => {});
      return;
    }
    setInfo(null);
    start(async () => {
      // A page left open across an update can't reach the server's new code: say so instead of
      // spinning forever, and offer a reload.
      const timeout = new Promise<null>((r) => setTimeout(() => r(null), 12000));
      try {
        const r = await Promise.race([challengeListAction(), timeout]);
        if (r) {
          have.current = true;
          setInfo(r);
        } else if (!have.current) setFailed(true);
      } catch {
        if (!have.current) setFailed(true);
      }
    });
  };
  const onOpen = (o: boolean) => {
    setOpen(o);
    if (!o) return;
    setMsg(null);
    setChosen([]);
    load();
  };

  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= room ? c : [...c, id]));

  const send = () =>
    start(async () => {
      setSending(true);
      const r = await challengeAction(chosen, game).catch(() => ({ id: undefined, error: "Couldn't send the invites. Reload the page and try again." }));
      setSending(false);
      if (r.id) router.push(`/arcade/duel/${r.id}`);
      else setMsg(r.error ?? "Couldn't send the invites.");
    });

  const people = (info?.friends ?? []).map((f) => ({ ...f, disabledReason: f.premium ? null : "Needs Premium to play live" }));

  return (
    <>
      <button onClick={() => onOpen(true)} className="mx-auto flex items-center gap-2 rounded-full border border-primary/50 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/20">
        <Swords className="size-4" /> Challenge friends live (up to {maxPlayers(game)})
      </button>
      <Dialog open={open} onOpenChange={onOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>{DUEL_GAME_LABEL[game]}</DialogTitle>
          <DialogDescription>
            Search the people you follow and pick up to {room}. Each gets a notification, joins your lobby, and you press Start once everyone&apos;s in.
          </DialogDescription>
          {failed ? (
            <div className="space-y-2 text-sm">
              <p>Couldn&apos;t load the people you follow. The site may have just updated.</p>
              <div className="flex gap-2">
                <button onClick={() => location.reload()} className="rounded-full bg-primary px-4 py-1.5 font-semibold text-primary-foreground">Reload the page</button>
                <button onClick={load} className="rounded-full border px-4 py-1.5 font-medium">Try again</button>
              </div>
            </div>
          ) : !info ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>
          ) : !info.signedIn ? (
            <Link href="/login" className="text-sm font-medium text-primary hover:underline">Sign in to challenge friends</Link>
          ) : !info.premium ? (
            <p className="text-sm">
              Live challenges are part of Premium.{" "}
              <Link href="/premium" className="font-medium text-primary hover:underline">See Premium</Link>
            </p>
          ) : !info.friends.length ? (
            <p className="text-sm text-muted-foreground">Follow people and they&apos;ll show up here. Live challenges are with Premium players.</p>
          ) : (
            <div className="space-y-2">
              <PeoplePicker
                people={people}
                chosen={chosen}
                onToggle={toggle}
                max={room}
                disabled={sending}
                placeholder="Search people you follow"
                recentLabel="Played recently"
                restLabel="People you follow"
                emptyHint={(q) => (
                  <>
                    No one you follow matches &ldquo;{q}&rdquo;.{" "}
                    <Link href={`/lobby?q=${encodeURIComponent(q)}`} className="font-medium text-primary hover:underline">Find and follow them</Link> first.
                  </>
                )}
              />
              <button
                disabled={!chosen.length || sending}
                onClick={send}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {sending && <Loader2 className="size-4 animate-spin" />}
                {chosen.length ? `Invite ${chosen.length} and open the lobby` : `Pick up to ${room}`}
              </button>
            </div>
          )}
          {msg && <p className="text-sm text-destructive">{msg}</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}
