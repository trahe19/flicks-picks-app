"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Swords, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { challengeAction, challengeListAction } from "@/app/actions/duel";
import { DUEL_GAME_LABEL, type DuelGame, type DuelPlayer } from "@/utils/duel";

/** "Challenge a friend": pick a Premium player you follow and send a live 1v1 invite. */
export function ChallengeButton({ game }: { game: DuelGame }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<{ signedIn: boolean; premium: boolean; friends: DuelPlayer[] } | null>(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [, start] = useTransition();

  const onOpen = (o: boolean) => {
    setOpen(o);
    if (!o) return;
    setMsg(null);
    start(async () => setInfo(await challengeListAction()));
  };

  const send = (p: DuelPlayer) =>
    start(async () => {
      setSending(p.id);
      const r = await challengeAction(p.id, game);
      setSending(null);
      if (r.id) router.push(`/arcade/duel/${r.id}`);
      else setMsg(r.error ?? "Couldn't send the challenge.");
    });

  const list = (info?.friends ?? []).filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <button onClick={() => onOpen(true)} className="mx-auto flex items-center gap-2 rounded-full border border-primary/50 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/20">
        <Swords className="size-4" /> Challenge a friend, live 1v1
      </button>
      <Dialog open={open} onOpenChange={onOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>{DUEL_GAME_LABEL[game]}</DialogTitle>
          <DialogDescription>Pick someone you follow. They get a notification, and you play live on your own screens.</DialogDescription>
          {!info ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>
          ) : !info.signedIn ? (
            <Link href="/login" className="text-sm font-medium text-primary hover:underline">Sign in to challenge friends</Link>
          ) : !info.premium ? (
            <p className="text-sm">
              Live 1v1 challenges are part of Premium.{" "}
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
                {list.map((p) => (
                  <li key={p.id}>
                    <button disabled={!!sending} onClick={() => send(p)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-white/5 disabled:opacity-60">
                      {p.avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.avatar} alt="" className="size-9 rounded-full object-cover" />
                      ) : (
                        <span className="flex size-9 items-center justify-center rounded-full bg-muted font-bold">{p.name.slice(0, 1).toUpperCase()}</span>
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                      {sending === p.id ? <Loader2 className="size-4 animate-spin" /> : <span className="text-xs font-semibold text-primary">Challenge</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {msg && <p className="text-sm text-destructive">{msg}</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}
