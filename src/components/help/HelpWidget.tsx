"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X, Send, ArrowUpRight } from "lucide-react";
import { HELP_ARTICLES, SUGGESTED_HELP_IDS, type HelpArticle } from "@/content/help";
import { searchHelp } from "@/utils/help-search";
import { sendFeedbackAction } from "@/app/actions/feedback";

type Msg =
  | { from: "bot"; text: string; articles?: HelpArticle[]; offerSend?: string; link?: string }
  | { from: "me"; text: string };

const GREETING: Msg = {
  from: "bot",
  text: "Hey! Ask me anything about how FlicksPicks works, or tell us about a bug or idea.",
  articles: SUGGESTED_HELP_IDS.map((id) => HELP_ARTICLES.find((a) => a.id === id)!).filter(Boolean),
};

/**
 * Bottom-right Help chat. Answers come instantly from the help articles
 * (no AI, no network). Anything we can't answer, or any bug/idea, is sent to
 * the team's feedback inbox (feedback table) with the page it came from.
 */
export function HelpWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [text, setText] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, open]);

  // Hide inside the live draft room so it never covers the pick button, and on the sign-in
  // screens, which have their own help links.
  if (pathname?.includes("/draft") || /^\/(login|signup|reset-password|join|invite)/.test(pathname ?? "")) return null;

  function ask(question: string) {
    const q = question.trim();
    if (!q) return;
    setText("");
    const isReport = /\b(bug|broken|error|crash|doesn'?t work|not working|idea|suggest|feature|wish)\b/i.test(q);
    const hits = isReport ? [] : searchHelp(q, 2);
    if (!hits.length && !isReport) {
      // Unanswered questions are exactly what the team needs to see: send them automatically.
      setMsgs((m) => [...m, { from: "me", text: q }, { from: "bot", text: "I don't have an answer for that one yet, so I sent it to the team. Add your email below if you'd like a reply." }]);
      void sendFeedbackAction({ kind: "question", message: q, email: email || undefined, page: pathname ?? undefined });
      return;
    }
    const reply: Msg = hits.length
      ? { from: "bot", text: hits[0].answer, link: hits[0].href, articles: hits.slice(1), offerSend: q }
      : { from: "bot", text: "Thanks! Want me to send this to the team? They read every one.", offerSend: q };
    setMsgs((m) => [...m, { from: "me", text: q }, reply]);
  }

  function showArticle(a: HelpArticle) {
    setMsgs((m) => [...m, { from: "me", text: a.question }, { from: "bot", text: a.answer, link: a.href }]);
  }

  function send(message: string) {
    startTransition(async () => {
      const isBug = /\b(bug|broken|error|crash|doesn'?t work|not working)\b/i.test(message);
      const isIdea = /\b(idea|suggest|feature|wish)\b/i.test(message);
      const res = await sendFeedbackAction({
        kind: isBug ? "bug" : isIdea ? "idea" : "question",
        message,
        email: email || undefined,
        page: pathname ?? undefined,
      });
      setMsgs((m) => [
        ...m,
        { from: "bot", text: res.error ? res.error : "Sent! Thanks — the team will take a look." + (email ? " We'll reply by email." : "") },
      ]);
      if (!res.error) setSent((prev) => new Set(prev).add(message));
    });
  }

  return (
    <div data-help-widget className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-50 flex flex-col items-end gap-3 md:bottom-6 md:right-6">
      {open && (
        <div className="flex h-[min(520px,75vh)] w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-background/95 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between border-b bg-primary/10 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">FlicksPicks Help</p>
              <p className="text-[11px] text-muted-foreground">Rules, questions, bugs & ideas</p>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close help" className="rounded-md p-1 hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {msgs.map((m, i) =>
              m.from === "me" ? (
                <div key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
                  {m.text}
                </div>
              ) : (
                <div key={i} className="max-w-[92%] space-y-2">
                  {m.text && <div className="rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm">{m.text}</div>}
                  {m.link && (
                    <Link href={m.link} onClick={() => setOpen(false)} className="flex items-center gap-1 pl-1 text-xs text-primary hover:underline">
                      Read more <ArrowUpRight className="size-3" />
                    </Link>
                  )}
                  {m.articles?.map((a) => (
                    <button key={a.id} onClick={() => showArticle(a)} className="block w-full rounded-xl border px-3 py-2 text-left text-xs hover:border-primary/60">
                      {a.question}
                    </button>
                  ))}
                  {m.offerSend && !sent.has(m.offerSend) && (
                    <button
                      disabled={pending}
                      onClick={() => send(m.offerSend!)}
                      className="rounded-full border border-primary/50 px-3 py-1 text-xs text-primary hover:bg-primary/10 disabled:opacity-50"
                    >
                      {m.articles?.length ? "Not what you asked? Send it to the team" : "Send this to the team"}
                    </button>
                  )}
                </div>
              ),
            )}
            <div ref={endRef} />
          </div>

          <div className="space-y-2 border-t p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(text);
              }}
              className="flex items-center gap-2"
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Ask a question or report a bug…"
                maxLength={2000}
                className="h-9 flex-1 rounded-full border bg-transparent px-3 text-sm outline-none focus:border-primary/60"
              />
              <button type="submit" aria-label="Send" className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50" disabled={!text.trim()}>
                <Send className="size-4" />
              </button>
            </form>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="Email (optional, if you want a reply)"
              className="h-7 w-full rounded-md bg-transparent px-1 text-[11px] text-muted-foreground outline-none placeholder:text-muted-foreground/70"
            />
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close help" : "Open help"}
        className="group flex items-center gap-2 rounded-full bg-[#1c140b] p-0.5 text-sm font-semibold text-[#f7f3ea] opacity-90 shadow-[0_0_0_2px_#f5b942,0_0_14px_rgba(245,185,66,0.3)] transition hover:scale-105 hover:opacity-100 sm:p-1 sm:pr-4 sm:opacity-100"
      >
        {open ? (
          <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground sm:size-11"><X className="size-5" /></span>
        ) : (
          // The popcorn mascot, cropped in on his face.
          <span aria-hidden className="size-9 rounded-full bg-[url(/brand/mascot.webp)] bg-[length:260%] bg-[position:50%_40%] ring-1 ring-black/40 sm:size-11" />
        )}
        {!open && <span className="hidden sm:inline">Help</span>}
      </button>
    </div>
  );
}
