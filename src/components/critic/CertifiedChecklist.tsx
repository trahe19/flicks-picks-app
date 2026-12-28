import Link from "next/link";
import { BadgeCheck, Check, Circle } from "lucide-react";
import type { Certification } from "@/services/certified.service";

/** On your own profile: how close you are to Certified Critic, with a link for each step. */
export function CertifiedChecklist({ cert }: { cert: Certification }) {
  if (!cert.checks.length) return null;
  const done = cert.checks.filter((c) => c.done).length;
  if (cert.certified) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
        <BadgeCheck className="size-5 shrink-0 text-primary" />
        <p className="text-sm">You&apos;re a <span className="font-semibold text-primary">Certified Critic</span>. Keep reviewing to hold onto it.</p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-semibold">
          <BadgeCheck className="size-5 text-primary" /> Become a Certified Critic
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">{done} of {cert.checks.length}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">The badge shows next to your name once you meet every step.</p>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary" style={{ width: `${(done / cert.checks.length) * 100}%` }} />
      </div>
      <ul className="mt-3 space-y-1.5">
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
    </section>
  );
}
