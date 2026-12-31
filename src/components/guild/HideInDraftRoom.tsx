"use client";

import { usePathname } from "next/navigation";

/**
 * Hides guild-level menus while you're in a live draft room, so the room is only the draft.
 * (The guild name above stays as the way back out.)
 */
export function HideInDraftRoom({ live, children }: { live: boolean; children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  if (live && /\/draft\/?$/.test(pathname)) return null;
  return <>{children}</>;
}
