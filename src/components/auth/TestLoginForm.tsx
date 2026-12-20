"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { testSignInAction } from "@/app/(auth)/login/actions";

/** Small email + password form for the test account (preview deployments / ?test=1 only). */
export function TestLoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(testSignInAction, null);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-dashed p-3">
      <p className="text-xs font-medium text-muted-foreground">Test account sign-in</p>
      <input type="hidden" name="next" value={next ?? ""} />
      <input name="email" type="email" autoComplete="username" placeholder="Email" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
      <input name="password" type="password" autoComplete="current-password" placeholder="Password" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
      <Button type="submit" size="sm" variant="outline" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
