import Link from "next/link";
import { BadgeCheck, Check, Circle } from "lucide-react";
import type { Certification } from "@/services/certified.service";

/** On your own profile: how close you are to Certified Critic, with a link for each step. */
export function CertifiedChecklist({ cert }: { cert: Certification }) {
  if (!cert.checks.length) return null;
  const done = cert.checks.filter((c) => c.done).length;
  if (cert.certified) {
    return (
      <section className="flex items-center gap-3 border-y border-white/8 py-3">
        <BadgeCheck className="size-5 shrink-0 text-primary" />
        <p className="text-sm">You&apos;re a <span className="font-semibold text-primary">Certified Critic</span>. Keep reviewing to hold onto it.</p>
      </section>
    );
  }
  // Folded into one line by default so it doesn't push your Top Four down; open it for the steps.
  return (
    <details className="group border-y border-white/8 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-3 text-sm [&::-webkit-details-marker]:hidden">
        <BadgeCheck className="size-5 shrink-0 text-primary" />
        <span className="flex-1">
          <span className="font-semibold">Certified Critic</span>
          <span className="text-muted-foreground"> · {done} of {cert.checks.length} steps</span>
        </span>
        <span className="h-1 w-24 overflow-hidden rounded-full bg-muted">
          <span className="block h-full bg-primary" style={{ width: `${(done / cert.checks.length) * 100}%` }} />
        </span>
        <span className="text-xs text-primary group-open:hidden">See steps</span>
        <span className="hidden text-xs text-muted-foreground group-open:inline">Hide</span>
      </summary>
      <p className="mt-2 text-xs text-muted-foreground">The badge shows next to your name once you meet every step.</p>
      <ul className="mt-2 space-y-1">
        {cert.checks.map((c) => (
          <li key={c.key}>
            <Link href={c.href} className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-sm hover:bg-white/[0.03]">
              {c.done ? <Check className="size-4 shrink-0 text-primary" /> : <Circle className="size-4 shrink-0 text-muted-foreground/50" />}
              <span className={c.done ? "flex-1 text-muted-foreground line-through" : "flex-1"}>{c.label}</span>
              {!c.done && c.progress && <span className="text-xs tabular-nums text-muted-foreground">{c.progress}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
