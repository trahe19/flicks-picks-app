"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { updatePasswordAction } from "@/app/(auth)/login/actions";

export function NewPasswordForm() {
  const [state, save, pending] = useActionState(updatePasswordAction, null);
  return (
    <form action={save} className="space-y-3">
      <label className="block space-y-1 text-sm font-medium">
        New password
        <input name="password" type="password" autoComplete="new-password" required minLength={8} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
      </label>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Saving…" : "Save password"}</Button>
    </form>
  );
}
