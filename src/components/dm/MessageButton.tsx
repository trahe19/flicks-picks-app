"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { openThreadAction } from "@/app/actions/dm";

/** "Message" on someone's profile: opens your conversation with them. */
export function MessageButton({ userId, className }: { userId: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await openThreadAction(userId);
            if (r.error || !r.threadId) return setError(r.error ?? "Couldn't open messages.");
            router.push(`/messages/${r.threadId}`);
          })
        }
        className={className ?? "w-full rounded-lg bg-white/10 px-3 py-1.5 text-center text-sm font-semibold hover:bg-white/15 disabled:opacity-60"}
      >
        {pending ? "Opening…" : "Message"}
      </button>
      {error && <p className="col-span-full text-xs text-destructive">{error}</p>}
    </>
  );
}
