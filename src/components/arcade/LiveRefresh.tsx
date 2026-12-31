"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-reads the page every so often (awards night: new winners and standings), only while it's on screen. */
export function LiveRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
