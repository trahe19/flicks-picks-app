"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Reloads the page's data once after a few seconds, for stats that were still loading. */
export function RefreshSoon({ seconds = 6 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => router.refresh(), seconds * 1000);
    return () => clearTimeout(t);
  }, [router, seconds]);
  return null;
}
