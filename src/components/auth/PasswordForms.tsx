"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { forgotPasswordAction, passwordSignInAction, signUpAction } from "@/app/(auth)/login/actions";

const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

/**
 * Email/username + password forms. Real <form>s with proper autocomplete hints, so browsers and
 * password managers offer to save and fill the login.
 */
export function PasswordForms({ signup, next }: { signup: boolean; next?: string }) {
  const [forgot, setForgot] = useState(false);
  const [inState, signIn, signingIn] = useActionState(passwordSignInAction, null);
  const [upState, signUp, signingUp] = useActionState(signUpAction, null);
  const [fState, sendReset, sending] = useActionState(forgotPasswordAction, null);

  if (signup)
    return (
      <form action={signUp} className="space-y-3">
        <input type="hidden" name="next" value={next ?? ""} />
        <label className={label}>
          Username
          <input name="username" autoComplete="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" className={field} placeholder="moviebuff_99" />
        </label>
        <label className={label}>
          Email
          <input name="email" type="email" autoComplete="email" required className={field} />
        </label>
        <label className={label}>
          Password
          <input name="password" type="password" autoComplete="new-password" required minLength={8} className={field} placeholder="At least 8 characters" />
        </label>
        {upState?.error && <p className="text-sm text-destructive">{upState.error}</p>}
        {upState?.sent && <p className="rounded-md bg-primary/10 p-2 text-sm text-primary">{upState.sent}</p>}
        <Button type="submit" className="w-full" disabled={signingUp}>{signingUp ? "Creating your account…" : "Create account"}</Button>
      </form>
    );

  if (forgot)
    return (
      <form action={sendReset} className="space-y-3">
        <label className={label}>
          Email or username
          <input name="identifier" autoComplete="username" required className={field} />
        </label>
        {fState?.sent && <p className="rounded-md bg-primary/10 p-2 text-sm text-primary">{fState.sent}</p>}
        <Button type="submit" className="w-full" disabled={sending}>{sending ? "Sending…" : "Email me a reset link"}</Button>
        <button type="button" onClick={() => setForgot(false)} className="w-full text-center text-xs text-muted-foreground hover:text-foreground">Back to sign in</button>
      </form>
    );

  return (
    <form action={signIn} className="space-y-3">
      <input type="hidden" name="next" value={next ?? ""} />
      <label className={label}>
        Email or username
        <input name="identifier" autoComplete="username" required className={field} />
      </label>
      <label className={label}>
        <span className="flex items-baseline justify-between">
          Password
          <button type="button" onClick={() => setForgot(true)} className="text-xs font-normal text-primary hover:underline">Forgot password?</button>
        </span>
        <input name="password" type="password" autoComplete="current-password" required className={field} />
      </label>
      {inState?.error && <p className="text-sm text-destructive">{inState.error}</p>}
      <Button type="submit" className="w-full" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}
