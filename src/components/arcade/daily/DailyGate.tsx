"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";

/**
 * Today's daily, already finished on your account. If this device still has the board, show it as normal;
 * if not (another phone, the home-screen app vs. Safari, cleared storage), show the result instead of a fresh game.
 */
export function DailyGate({ storageKey, result, practiceHref, children }: {
  storageKey: string;
  result: string;
  practiceHref: string;
  children: ReactNode;
}) {
  const [local, setLocal] = useState<boolean | null>(null);
  useEffect(() => {
    let has = false;
    try {
      has = !!localStorage.getItem(storageKey);
    } catch {}
    const t = setTimeout(() => setLocal(has), 0);
    return () => clearTimeout(t);
  }, [storageKey]);

  if (local === null) return null;
  if (local) return <>{children}</>;
  return (
    <section className="fp-card mx-auto max-w-md space-y-3 p-6 text-center">
      <CheckCircle2 className="mx-auto size-8 text-primary" />
      <p className="text-sm text-muted-foreground">You already played today’s</p>
      <p className="text-2xl font-semibold">{result}</p>
      <p className="text-xs text-muted-foreground">A new one drops at midnight Eastern.</p>
      <div className="flex justify-center gap-2 pt-1">
        <Link href={practiceHref} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Practice</Link>
        <Link href="/arcade" className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium">More games</Link>
      </div>
    </section>
  );
}
