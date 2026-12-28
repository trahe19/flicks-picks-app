"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Swords, Loader2, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { challengeAction, challengeListAction } from "@/app/actions/duel";
import { DUEL_GAME_LABEL, MAX_PLAYERS, type DuelGame, type DuelPlayer } from "@/utils/duel";

/** "Challenge friends": pick up to three Premium players you follow; you host and start when they're in. */
export function ChallengeButton({ game }: { game: DuelGame }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<{ signedIn: boolean; premium: boolean; friends: DuelPlayer[] } | null>(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const room = MAX_PLAYERS - 1;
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

  const list = (info?.friends ?? []).filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <button onClick={() => onOpen(true)} className="mx-auto flex items-center gap-2 rounded-full border border-primary/50 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/20">
        <Swords className="size-4" /> Challenge friends live (up to {MAX_PLAYERS})
      </button>
      <Dialog open={open} onOpenChange={onOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>{DUEL_GAME_LABEL[game]}</DialogTitle>
          <DialogDescription>
            Pick up to {room} people you follow. Each gets a notification, joins your lobby, and you press Start once everyone you want is in.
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
            <p className="text-sm text-muted-foreground">Follow other Premium players and they&apos;ll show up here.</p>
          ) : (
            <div className="space-y-2">
              {info.friends.length > 6 && (
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people you follow" className="h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus:border-primary/60" />
              )}
              <ul className="max-h-72 space-y-1 overflow-y-auto">
                {list.map((p) => {
                  const on = chosen.includes(p.id);
                  const full = !on && chosen.length >= room;
                  return (
                    <li key={p.id}>
                      <button
                        disabled={sending || full}
                        onClick={() => toggle(p.id)}
                        aria-pressed={on}
                        className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-white/5 disabled:opacity-40", on && "bg-primary/10")}
                      >
                        {p.avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.avatar} alt="" className="size-9 rounded-full object-cover" />
                        ) : (
                          <span className="flex size-9 items-center justify-center rounded-full bg-muted font-bold">{p.name.slice(0, 1).toUpperCase()}</span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                        <span className={cn("flex size-5 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-white/25")}>
                          {on && <Check className="size-3.5" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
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
