"use client";

import { useState, useTransition } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { shareToAction } from "@/app/actions/dm";
import { PeoplePicker } from "./PeoplePicker";
import { DmAttachmentCard } from "./DmAttachmentCard";
import type { DmAttachment } from "@/services/dm.service";

/** Send a movie, post, article, profile or list to friends, each in your chat with them. */
export function SendToFriendsDialog({ open, onOpenChange, attachment }: { open: boolean; onOpenChange: (v: boolean) => void; attachment: DmAttachment }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = (v: boolean) => {
    onOpenChange(v);
    if (!v) {
      setPicked([]);
      setNote("");
      setDone(null);
      setError(null);
    }
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-sm border-white/10 bg-[#0d0b14]/95 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle>Send to friends</DialogTitle>
          <DialogDescription className="sr-only">Pick people to send this to.</DialogDescription>
        </DialogHeader>
        {done !== null ? (
          <div className="space-y-3 py-4 text-center">
            <p className="eyebrow text-primary">Sent</p>
            <p className="text-sm text-muted-foreground">Sent to {done} {done === 1 ? "person" : "people"}. It&apos;s in your messages.</p>
            <Button onClick={() => close(false)} className="w-full">Done</Button>
          </div>
        ) : (
          <>
            <DmAttachmentCard a={attachment} />
            <PeoplePicker selected={picked} onToggle={(p) => setPicked((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} />
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} placeholder="Add a message (optional)" className="h-10 w-full rounded-xl border border-white/10 bg-background px-3 text-sm outline-none focus:border-primary/60" />
            {error && <p className="text-xs text-destructive">{error}</p>}
            <Button
              disabled={!picked.length || pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const r = await shareToAction(picked, attachment, note || null);
                  if (r.error) return setError(r.error);
                  setDone(r.sent ?? picked.length);
                })
              }
              className="w-full font-semibold"
            >
              {pending ? "Sending…" : picked.length > 1 ? `Send to ${picked.length}` : "Send"}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
