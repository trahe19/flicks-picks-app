"use client";

import { usePathname } from "next/navigation";

/** Shows its children only on the guild's Overview page (the guild header and sim controls). */
export function OnlyOnOverview({ guildId, children }: { guildId: string; children: React.ReactNode }) {
  const pathname = usePathname();
  return pathname === `/guilds/${guildId}` || pathname === `/guilds/${guildId}/` ? <>{children}</> : null;
}
