"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Clapperboard, ListOrdered, Plus, Trophy, Scale, Package, Eye } from "lucide-react";
import { listOfTheWeek, weeklyHref } from "@/utils/templates";

const ITEMS = [
  { href: "/make?t=tier", label: "Tier list", sub: "Rank movies S to F", icon: ListOrdered, color: "#ff5c7a" },
  { href: "/make?t=top10", label: "Top 10", sub: "Your 10 best, in order", icon: Trophy, color: "#f5b942" },
  { href: "/make?t=overunder", label: "Overrated vs underrated", sub: "Hot takes, two columns", icon: Scale, color: "#7bd88f" },
  { href: "/make?t=starter", label: "Starter pack", sub: "Where a fan should start", icon: Package, color: "#4cc9f0" },
  { href: "/make?t=watchnext", label: "Seen it / Want to see it", sub: "What you've watched, what's next", icon: Eye, color: "#9b8cff" },
  { href: "/studio", label: "Studio edit", sub: "Cut movie moments to a song", icon: Clapperboard, color: "#ff5c5c" },
];

/** The "Create" button in the header: every kind of post in one place. */
export function CreateMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const week = listOfTheWeek();
  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Create a post"
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 px-2.5 text-sm font-medium text-foreground/90 transition hover:border-primary/60 hover:text-primary"
      >
        <Plus className="size-4" />
        <span className="hidden lg:inline">Create</span>
      </button>
      {open && (
        <div className="absolute right-0 top-10 z-50 w-72 rounded-2xl border bg-card p-2 shadow-2xl">
          <Link href={weeklyHref(week)} onClick={() => setOpen(false)} className="mb-1 block rounded-xl bg-primary/10 p-2.5 hover:bg-primary/15">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-primary">List of the week</span>
            <span className="block text-sm font-semibold leading-snug">{week.title}</span>
          </Link>
          {ITEMS.map((it) => (
            <Link key={it.href} href={it.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl p-2 hover:bg-accent">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${it.color}22`, color: it.color }}>
                <it.icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{it.label}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{it.sub}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
