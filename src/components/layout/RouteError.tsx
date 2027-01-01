"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { canReloadForUpdate, isStaleBuildError, reloadOnceForUpdate } from "@/utils/stale-build";

/** The error screen for any page. If the cause is a just-released update, it quietly reloads. */
export function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [updating] = useState(() => isStaleBuildError(error.message, error.name) && canReloadForUpdate());
  useEffect(() => {
    if (updating) reloadOnceForUpdate();
    else console.error(error);
  }, [error, updating]);

  if (updating) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
        <p className="eyebrow text-primary">New version</p>
        <p className="text-muted-foreground text-sm">FlicksPicks just updated. Reloading…</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="eyebrow text-primary">Reel jam</p>
      <h2 className="text-xl font-semibold">This page didn&apos;t load.</h2>
      <p className="text-muted-foreground max-w-sm text-sm">Try again. If it keeps happening, reload the page.</p>
      <div className="flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" onClick={() => location.reload()}>Reload</Button>
      </div>
    </div>
  );
}
