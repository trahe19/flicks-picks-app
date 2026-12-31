"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { matchMessagesAction, sendMatchMessageAction } from "@/app/actions/duel";
import type { MatchMessage } from "@/services/duel.service";
import { cn } from "@/lib/utils";

const QUICK = ["GG", "Nice one", "Lucky guess", "Too easy", "Rematch?"];

/**
 * Chat for a live match. New messages are hard to miss while it's closed: a pop-up, a pulsing button
 * with a count, a buzz on phones, and the count in the tab title. Opening it never covers the game:
 * on wide screens it docks as a column on the right (the page makes room), and on phones it's a
 * short sheet at the bottom with matching space added under the page. Messages arrive live
 * (Supabase Realtime), with a slow poll as backup.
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
        try {
          navigator.vibrate?.(80);
        } catch {
          /* not supported */
        }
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

  // The pop-up stays up long enough to read mid-game.
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => setPeek(null), 6500);
    return () => clearTimeout(t);
  }, [peek]);

  // Unread count in the tab title, for when you've switched away.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\) /, "");
    document.title = unread ? `(${unread > 9 ? "9+" : unread}) ${base}` : base;
    return () => {
      document.title = document.title.replace(/^\(\d+\+?\) /, "");
    };
  }, [unread]);

  // While open, the page makes room for the chat instead of sitting under it.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("match-chat-open", open);
    return () => root.classList.remove("match-chat-open");
  }, [open]);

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
    <>
      {open && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex h-[38vh] flex-col overflow-hidden rounded-t-2xl border-t border-primary/30 bg-[#0d0a07] text-left shadow-[0_-12px_40px_rgba(0,0,0,0.6)] md:bottom-0 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:top-24 lg:h-auto lg:w-80 lg:rounded-2xl lg:border lg:border-primary/30">
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <p className="eyebrow text-primary">Match chat</p>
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

      {!open && (
        <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-40 flex flex-col items-start gap-2 text-left md:bottom-6 md:left-6">
          {peek && (
            <button type="button" onClick={toggle} aria-live="polite" className="max-w-[min(85vw,320px)] rounded-2xl border border-primary/60 bg-[#1c140b] px-4 py-2.5 text-left shadow-[0_0_24px_rgba(245,185,66,0.3)]">
              <span className="eyebrow block text-[11px] text-primary">{who(peek.userId)} says</span>
              <span className="line-clamp-2 text-sm text-[#f7f3ea]">{peek.body}</span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">Tap to reply</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label={unread ? `Open chat, ${unread} new` : "Open chat"}
            className={cn(
              "relative flex h-12 items-center gap-2 rounded-full border bg-[#0d0a07] px-4 text-sm font-semibold shadow-xl hover:border-primary/60",
              unread > 0 && "border-primary shadow-[0_0_0_3px_rgba(245,185,66,0.25),0_0_20px_rgba(245,185,66,0.35)] motion-safe:animate-pulse",
            )}
          >
            <MessageCircle className="size-5 text-primary" /> Chat
            {unread > 0 && (
              <span className="num absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1 text-sm text-primary-foreground">{unread > 9 ? "9+" : unread}</span>
            )}
          </button>
        </div>
      )}
    </>
  );
}
