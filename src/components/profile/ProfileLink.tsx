"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Wraps a person's name or picture so tapping it opens their profile. Use it anywhere a member
 * shows up. It stops the tap from reaching a card or row underneath, so it never also triggers
 * whatever the row does.
 */
export function ProfileLink({ id, children, className, title }: { id: string | null | undefined; children: ReactNode; className?: string; title?: string }) {
  if (!id) return <>{children}</>;
  return (
    <Link
      href={`/u/${id}`}
      title={title}
      onClick={(e) => e.stopPropagation()}
      className={cn("min-w-0 hover:underline focus-visible:underline", className)}
    >
      {children}
    </Link>
  );
}
