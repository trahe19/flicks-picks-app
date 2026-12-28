"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { loadChatAction, sendChatAction } from "@/app/(app)/guilds/[guildId]/awards-night/actions";
import type { ChatMessage } from "@/services/chat.service";
import { ProfileLink } from "@/components/profile/ProfileLink";

/** Refreshes the scoreboard every 30 seconds while the page is open. */
export function LiveRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

/** Guild chat (polls every few seconds). App moments show as centered lines, not bubbles. */
export function GuildChat({ guildId, me, initial, tall }: { guildId: string; me: string; initial: ChatMessage[]; tall?: boolean }) {
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(async () => {
      const r = await loadChatAction(guildId);
      if (!r.error) setMessages(r.messages);
    }, 5000);
    return () => clearInterval(t);
  }, [guildId]);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [messages.length]);
  const send = () =>
    start(async () => {
      setError(null);
      const r = await sendChatAction(guildId, text);
      if (r.error) return setError(r.error);
      setText("");
      const fresh = await loadChatAction(guildId);
      if (!fresh.error) setMessages(fresh.messages);
    });
  return (
    <section className={cn("flex flex-col rounded-xl border", tall ? "h-[calc(100dvh-16rem)] min-h-[24rem]" : "h-[28rem]")}>
      {!tall && <p className="border-b px-3 py-2 text-sm font-semibold">Guild chat</p>}
      <div ref={box} className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
        {messages.map((m) =>
          m.kind === "event" ? (
            <p key={m.id} className="mx-auto max-w-[90%] py-1 text-center text-xs text-muted-foreground">{m.body}</p>
          ) : (
          <div key={m.id} className={cn("max-w-[85%] rounded-lg px-2.5 py-1.5", m.user_id === me ? "ml-auto bg-primary/15" : "bg-muted/40")}>
            {m.user_id !== me && <p className="text-[11px] font-semibold text-muted-foreground"><ProfileLink id={m.user_id}>{m.name}</ProfileLink></p>}
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
          </div>
          ),
        )}
        {!messages.length && <p className="text-xs text-muted-foreground">No messages yet. Get the trash talk going.</p>}
      </div>
      <form
        className="flex gap-2 border-t p-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) send();
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Say something…" />
        <Button type="submit" size="icon" disabled={pending || !text.trim()} aria-label="Send">
          <Send className="size-4" />
        </Button>
      </form>
      {error && <p className="px-3 pb-2 text-xs text-destructive">{error}</p>}
    </section>
  );
}
