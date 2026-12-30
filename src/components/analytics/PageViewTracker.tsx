"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackAction } from "@/app/actions/events";

/**
 * One "page_view" per page visited, so the admin can see which features people use.
 * Path only (ids collapsed), no query strings, nothing typed.
 */
export function PageViewTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!pathname || pathname === last.current || pathname.startsWith("/admin") || pathname.startsWith("/api")) return;
    last.current = pathname;
    // /movies/8f3a… → /movies/:id so pages group together.
    const path = pathname.replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "/:id").replace(/\/\d+(?=\/|$)/g, "/:id");
    const t = setTimeout(() => void trackAction("page_view", { path }), 800);
    return () => clearTimeout(t);
  }, [pathname]);
  return null;
}
