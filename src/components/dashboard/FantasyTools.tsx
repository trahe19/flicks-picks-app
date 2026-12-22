import Link from "next/link";
import { FlaskConical, Swords } from "lucide-react";

/** Two big buttons: practice drafting, or replay a season. */
export function FantasyTools() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Link href="/mock-draft" className="group flex items-center justify-center gap-3 rounded-2xl bg-card px-5 py-6 text-lg font-bold ring-1 ring-white/10 transition hover:bg-primary hover:text-primary-foreground hover:ring-primary">
        <Swords className="size-6 text-primary transition group-hover:text-primary-foreground" /> Mock draft
      </Link>
      <Link href="/simulate" className="group flex items-center justify-center gap-3 rounded-2xl bg-card px-5 py-6 text-lg font-bold ring-1 ring-white/10 transition hover:bg-primary hover:text-primary-foreground hover:ring-primary">
        <FlaskConical className="size-6 text-primary transition group-hover:text-primary-foreground" /> Season simulator
      </Link>
    </div>
  );
}
