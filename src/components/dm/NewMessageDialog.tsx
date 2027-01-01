"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { openThreadAction } from "@/app/actions/dm";
import { PeoplePicker } from "./PeoplePicker";

/** Start (or jump to) a conversation with someone. */
export function NewMessageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm border-white/10 bg-[#0d0b14]/95 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
        </DialogHeader>
        <PeoplePicker
          multi={false}
          selected={[]}
          onToggle={async (p) => {
            setError(null);
            const r = await openThreadAction(p.id);
            if (r.error || !r.threadId) return setError(r.error ?? "Couldn't open that conversation.");
            onOpenChange(false);
            router.push(`/messages/${r.threadId}`);
          }}
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
