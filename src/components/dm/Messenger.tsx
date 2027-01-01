"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MoreHorizontal, PenSquare, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { threadAction, threadsAction, sendDmAction, leaveThreadAction, blockAction } from "@/app/actions/dm";
import { DmAttachmentCard } from "./DmAttachmentCard";
import { NewMessageDialog } from "./NewMessageDialog";
import type { DmMessage, DmPerson, DmThreadSummary } from "@/services/dm.service";

function Avatar({ p, size = 40 }: { p?: DmPerson; size?: number }) {
  const initials = (p?.name ?? "?").split(" ").map((n) => n[0] ?? "").join("").slice(0, 2).toUpperCase();
  return p?.avatar_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.avatar_url} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-full object-cover" />
  ) : (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
      {initials}
    </span>
  );
}

const when = (iso: string) => {
  const d = new Date(iso);
  const mins = (Date.now() - d.getTime()) / 60000;
  if (mins < 1) return "now";
  if (mins < 60) return `${Math.floor(mins)}m`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)}h`;
  if (mins < 60 * 24 * 7) return `${Math.floor(mins / 1440)}d`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const preview = (t: DmThreadSummary, me: string) => {
  const l = t.last;
  if (!l) return "";
  const who = l.user_id === me ? "You: " : "";
  return who + (l.body ?? (l.attachment ? `Sent ${l.attachment.title}` : ""));
};

/** The inbox, and the open conversation beside it (on phones, one at a time). */
export function Messenger({
  me,
  initialThreads,
  activeId,
  initialThread,
}: {
  me: string;
  initialThreads: DmThreadSummary[];
  activeId?: string;
  initialThread?: { others: DmPerson[]; messages: DmMessage[]; request: boolean };
}) {
  const router = useRouter();
  const [threads, setThreads] = useState(initialThreads);
  const [tab, setTab] = useState<"inbox" | "requests">(initialThread?.request ? "requests" : "inbox");
  const [newOpen, setNewOpen] = useState(false);

  // Keep the inbox fresh.
  useEffect(() => {
    const t = setInterval(async () => setThreads((await threadsAction()).threads), 15000);
    return () => clearInterval(t);
  }, []);

  const inbox = threads.filter((t) => !t.request);
  const requests = threads.filter((t) => t.request);
  const shown = tab === "inbox" ? inbox : requests;

  return (
    <div className="grid h-[calc(100dvh-9.5rem)] min-h-[28rem] overflow-hidden rounded-2xl border border-white/10 bg-card/60 md:grid-cols-[320px_1fr]">
      {/* Inbox */}
      <aside className={cn("flex min-h-0 flex-col border-white/10 md:border-r", activeId && "hidden md:flex")}>
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <h1 className="text-lg font-bold">Messages</h1>
          <button onClick={() => setNewOpen(true)} aria-label="New message" title="New message" className="rounded-full p-2 text-primary hover:bg-white/5">
            <PenSquare className="size-5" />
          </button>
        </div>
        <div className="flex gap-4 border-b border-white/10 px-4 text-sm">
          {(["inbox", "requests"] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)} className={cn("-mb-px border-b-2 pb-2 font-semibold", tab === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground")}>
              {k === "inbox" ? "Chats" : `Requests${requests.length ? ` · ${requests.length}` : ""}`}
            </button>
          ))}
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto py-1">
          {shown.map((t) => {
            const p = t.others[0];
            return (
              <li key={t.id}>
                <Link href={`/messages/${t.id}`} className={cn("flex items-center gap-3 px-4 py-2.5 hover:bg-white/5", t.id === activeId && "bg-white/[0.06]")}>
                  <Avatar p={p} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm", t.unread ? "font-bold" : "font-medium")}>{t.others.map((o) => o.name).join(", ") || "Conversation"}</span>
                    <span className={cn("block truncate text-xs", t.unread ? "text-foreground" : "text-muted-foreground")}>
                      {preview(t, me)} · {when(t.last_message_at)}
                    </span>
                  </span>
                  {t.unread && <span className="size-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                </Link>
              </li>
            );
          })}
          {!shown.length && (
            <li className="px-4 py-10 text-center text-sm text-muted-foreground">
              {tab === "inbox" ? (
                <>
                  No messages yet.
                  <br />
                  <button onClick={() => setNewOpen(true)} className="mt-3 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">
                    Message a friend
                  </button>
                </>
              ) : (
                "No requests. Messages from people you don't follow show up here."
              )}
            </li>
          )}
        </ul>
      </aside>

      {/* Conversation */}
      <section className={cn("min-h-0 flex-col", activeId ? "flex" : "hidden md:flex")}>
        {activeId && initialThread ? (
          <Thread key={activeId} me={me} threadId={activeId} initial={initialThread} onChange={async () => setThreads((await threadsAction()).threads)} onLeave={() => router.push("/messages")} />
        ) : (
          <div className="m-auto max-w-xs text-center">
            <p className="eyebrow text-primary">Your messages</p>
            <p className="mt-2 text-sm text-muted-foreground">Talk movies with friends, and send them movies, posts, articles and lists from anywhere on FlicksPicks with the send button.</p>
            <button onClick={() => setNewOpen(true)} className="mt-4 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">
              New message
            </button>
          </div>
        )}
      </section>

      <NewMessageDialog open={newOpen} onOpenChange={setNewOpen} />
    </div>
  );
}

function Thread({
  me,
  threadId,
  initial,
  onChange,
  onLeave,
}: {
  me: string;
  threadId: string;
  initial: { others: DmPerson[]; messages: DmMessage[]; request: boolean };
  onChange: () => void;
  onLeave: () => void;
}) {
  const [messages, setMessages] = useState(initial.messages);
  const [request, setRequest] = useState(initial.request);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const other = initial.others[0];

  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden) return;
      const r = await threadAction(threadId);
      if (r.messages) setMessages(r.messages);
    }, 4000);
    return () => clearInterval(t);
  }, [threadId]);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [messages.length]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    setError(null);
    const temp: DmMessage = { id: `temp-${Date.now()}`, user_id: me, body, attachment: null, created_at: new Date().toISOString() };
    setMessages((m) => [...m, temp]);
    start(async () => {
      const r = await sendDmAction(threadId, body);
      if (r.error || !r.message) {
        setMessages((m) => m.filter((x) => x.id !== temp.id));
        setText(body);
        return setError(r.error ?? "Couldn't send that.");
      }
      setMessages((m) => m.map((x) => (x.id === temp.id ? r.message! : x)));
      setRequest(false);
      onChange();
    });
  };

  // Group runs of messages by sender and time, like any chat app.
  const rows = useMemo(
    () =>
      messages.map((m, i) => {
        const prev = messages[i - 1];
        const gap = !prev || new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() > 30 * 60 * 1000;
        return { m, stamp: gap, first: gap || prev.user_id !== m.user_id };
      }),
    [messages],
  );

  return (
    <>
      <header className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5">
        <Link href="/messages" className="rounded-full p-1.5 hover:bg-white/5 md:hidden" aria-label="Back to messages">
          <ArrowLeft className="size-5" />
        </Link>
        <Avatar p={other} size={36} />
        <div className="min-w-0 flex-1">
          {other ? (
            <Link href={`/u/${other.id}`} className="block truncate text-sm font-semibold hover:underline">{initial.others.map((o) => o.name).join(", ")}</Link>
          ) : (
            <p className="text-sm font-semibold">Conversation</p>
          )}
          {other?.username && <p className="truncate text-xs text-muted-foreground">@{other.username}</p>}
        </div>
        <div className="relative">
          <button onClick={() => setMenu((v) => !v)} className="rounded-full p-1.5 hover:bg-white/5" aria-label="Conversation options">
            <MoreHorizontal className="size-5" />
          </button>
          {menu && (
            <div className="absolute right-0 top-9 z-10 w-48 overflow-hidden rounded-xl border border-white/10 bg-popover text-sm shadow-xl">
              {other && (
                <Link href={`/u/${other.id}`} className="block px-3 py-2 hover:bg-white/5">View profile</Link>
              )}
              <button
                className="block w-full px-3 py-2 text-left hover:bg-white/5"
                onClick={async () => {
                  await leaveThreadAction(threadId);
                  onLeave();
                }}
              >
                Delete conversation
              </button>
              {other && (
                <button
                  className="block w-full px-3 py-2 text-left text-destructive hover:bg-white/5"
                  onClick={async () => {
                    await blockAction(other.id);
                    await leaveThreadAction(threadId);
                    onLeave();
                  }}
                >
                  Block {other.name.split(" ")[0]}
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <div ref={box} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {rows.map(({ m, stamp, first }) => {
          const mine = m.user_id === me;
          return (
            <div key={m.id}>
              {stamp && (
                <p className="py-2 text-center text-[11px] text-muted-foreground">
                  {new Date(m.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </p>
              )}
              <div className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start", first && "mt-2")}>
                {m.attachment && <DmAttachmentCard a={m.attachment} mine={mine} />}
                {m.body && (
                  <p className={cn("max-w-[78%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-white/10")}>
                    {m.body}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        {!messages.length && <p className="pt-10 text-center text-sm text-muted-foreground">Say hi to {other?.name.split(" ")[0] ?? "them"}.</p>}
      </div>

      {request && (
        <p className="border-t border-white/10 px-4 py-2 text-xs text-muted-foreground">
          {other?.name ?? "This person"} isn&apos;t someone you follow. Reply to accept, or use the menu to delete or block.
        </p>
      )}
      <form
        className="flex items-end gap-2 border-t border-white/10 p-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 2000))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Message…"
          className="max-h-32 min-h-10 flex-1 resize-none rounded-2xl border border-white/10 bg-background px-3.5 py-2 text-sm focus:border-primary/60 focus:outline-none"
        />
        <button type="submit" disabled={pending || !text.trim()} aria-label="Send" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40">
          <Send className="size-4" />
        </button>
      </form>
      {error && <p className="px-3 pb-2 text-xs text-destructive">{error}</p>}
    </>
  );
}
