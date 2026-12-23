"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteAccountAction, usernameAction } from "@/app/actions/account";

/** Your username, for signing in without Google. */
export function UsernameField({ initial }: { initial: string | null }) {
  const [name, setName] = useState(initial ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2 rounded-xl border p-4">
      <p className="text-sm font-medium">Username</p>
      <p className="text-xs text-muted-foreground">It&apos;s what people see at the top of your profile (@{name || "username"}), and you can sign in with it. Letters, numbers and underscores.</p>
      <div className="flex gap-2">
        <span className="flex items-center text-sm text-muted-foreground">@</span>
        <input value={name} onChange={(e) => setName(e.target.value.toLowerCase())} maxLength={20} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm" placeholder="moviebuff_99" />
        <Button size="sm" disabled={pending || !name || name === initial} onClick={() => start(async () => setMsg((await usernameAction(name)).error ?? "Saved."))}>
          Save
        </Button>
      </div>
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}

/** Permanent delete, with a typed confirmation. */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="text-xs text-destructive underline underline-offset-2 hover:no-underline">
        Delete my account
      </button>
    );
  return (
    <div className="space-y-2">
      <p className="text-xs">
        This permanently deletes your account, ratings, posts and lists. Guilds you run pass to the next member. Type <b>DELETE</b> to confirm.
      </p>
      <div className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-1.5 text-sm" placeholder="DELETE" />
        <Button size="sm" variant="destructive" disabled={pending || text.trim().toUpperCase() !== "DELETE"} onClick={() => start(async () => setError((await deleteAccountAction(text)).error ?? null))}>
          {pending ? "Deleting…" : "Delete forever"}
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <button onClick={() => setOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
    </div>
  );
}
