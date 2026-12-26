"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteListAction } from "@/app/actions/lists";

/** Delete one of your saved lists from your profile (tap the trash, then confirm). */
export function DeleteListButton({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const stop = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  if (!asking)
    return (
      <button aria-label="Delete list" title="Delete list" onClick={(e) => (stop(e), setAsking(true))} className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-rose-400">
        <Trash2 className="size-4" />
      </button>
    );
  return (
    <span className="flex shrink-0 items-center gap-2 text-xs" onClick={stop}>
      <button
        disabled={pending}
        onClick={(e) => {
          stop(e);
          start(async () => {
            await deleteListAction(id);
            router.refresh();
          });
        }}
        className="font-semibold text-rose-400 hover:underline"
      >
        {pending ? "…" : "Delete"}
      </button>
      <button onClick={(e) => (stop(e), setAsking(false))} className="text-muted-foreground hover:text-foreground">
        Cancel
      </button>
    </span>
  );
}
