"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { matchMessagesAction, sendMatchMessageAction } from "@/app/actions/duel";
import type { MatchMessage } from "@/services/duel.service";
import { cn } from "@/lib/utils";

const QUICK = ["GG", "Nice one", "Lucky guess", "Too easy", "Rematch?"];

/**
 * Chat for a live match: a button with an unread count, a panel that slides up over the game, and
 * a short pop-up of each new message while the panel is closed. Messages arrive live (Supabase
 * Realtime), with a slow poll as backup.
 */
export function MatchChat({ matchId, meId, names }: { matchId: string; meId: string; names: Record<string, string> }) {
  const [messages, setMessages] = useState<MatchMessage[]>([]);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [peek, setPeek] = useState<MatchMessage | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const seen = useRef(new Set<string>());
  const list = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  const add = useCallback(
    (incoming: MatchMessage[]) => {
      const fresh = incoming.filter((m) => !seen.current.has(m.id));
      if (!fresh.length) return;
      for (const m of fresh) seen.current.add(m.id);
      setMessages((prev) => [...prev, ...fresh].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(-150));
      // Only count and pop up other people's messages that came in after the first load.
      const others = fresh.filter((m) => m.userId !== meId);
      if (loaded.current && others.length && !openRef.current) {
        setUnread((n) => n + others.length);
        setPeek(others[others.length - 1]);
      }
    },
    [meId],
  );

  const load = useCallback(async () => {
    const r = await matchMessagesAction(matchId);
    if (r.messages) add(r.messages);
    loaded.current = true;
  }, [matchId, add]);

  useEffect(() => {
    void load();
    const supabase = createClient();
    const channel = supabase
      .channel(`match-chat-${matchId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "match_messages", filter: `match_id=eq.${matchId}` }, (p) => {
        const r = p.new as { id: string; user_id: string; body: string; created_at: string };
        add([{ id: r.id, userId: r.user_id, body: r.body, at: r.created_at }]);
      })
      .subscribe();
    const iv = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 6000);
    return () => {
      clearInterval(iv);
      void supabase.removeChannel(channel);
    };
  }, [matchId, load, add]);

  // The pop-up fades after a few seconds.
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => setPeek(null), 4000);
    return () => clearTimeout(t);
  }, [peek]);

  // Keep the newest message in view while the panel is open.
  useEffect(() => {
    if (open) list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, messages.length]);

  const send = async (body: string) => {
    if (!body.trim() || sending) return;
    setSending(true);
    setError(null);
    const r = await sendMatchMessageAction(matchId, body);
    setSending(false);
    if (r.message) {
      add([r.message]);
      setText("");
    } else setError(r.error ?? "Couldn't send that.");
  };

  const toggle = () => {
    setOpen((o) => !o);
    setUnread(0);
    setPeek(null);
  };

  const who = (id: string) => (id === meId ? "You" : names[id] ?? "Player");

  return (
    <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-40 flex flex-col items-start gap-2 text-left md:bottom-6 md:left-6">
      {open && (
        <div className="flex h-[min(60vh,420px)] w-[min(92vw,360px)] flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl">
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <p className="text-sm font-semibold">Match chat</p>
            <button type="button" onClick={toggle} aria-label="Close chat" className="rounded-full p-1 text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <div ref={list} className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
            {!messages.length && <p className="pt-8 text-center text-sm text-muted-foreground">Say something to the table.</p>}
            {messages.map((m) => {
              const mine = m.userId === meId;
              return (
                <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                  {!mine && <span className="px-1 text-[11px] text-muted-foreground">{who(m.userId)}</span>}
                  <span className={cn("max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-sm", mine ? "bg-primary text-primary-foreground" : "bg-muted")}>{m.body}</span>
                </div>
              );
            })}
          </div>
          <div className="flex gap-1.5 overflow-x-auto border-t px-3 py-2">
            {QUICK.map((q) => (
              <button key={q} type="button" disabled={sending} onClick={() => void send(q)} className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium hover:border-primary/60">
                {q}
              </button>
            ))}
          </div>
          <form
            className="flex items-center gap-2 border-t px-3 py-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 200))}
              placeholder="Message"
              aria-label="Message"
              className="h-10 min-w-0 flex-1 rounded-full border bg-card px-4 text-base outline-none focus:border-primary"
            />
            <button type="submit" disabled={sending || !text.trim()} aria-label="Send" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40">
              <Send className="size-4" />
            </button>
          </form>
          {error && <p className="px-4 pb-2 text-xs text-destructive">{error}</p>}
        </div>
      )}

      {!open && peek && (
        <button type="button" onClick={toggle} className="max-w-[min(80vw,300px)] rounded-2xl border bg-background px-3 py-2 text-left text-sm shadow-xl">
          <span className="block text-[11px] text-muted-foreground">{who(peek.userId)}</span>
          <span className="line-clamp-2">{peek.body}</span>
        </button>
      )}

      <button
        type="button"
        onClick={toggle}
        aria-label={open ? "Close chat" : "Open chat"}
        className="relative flex h-12 items-center gap-2 rounded-full border bg-background px-4 text-sm font-semibold shadow-xl hover:border-primary/60"
      >
        <MessageCircle className="size-5 text-primary" /> Chat
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
    </div>
  );
}
