import Link from "next/link";
import { ArrowUpRight, ListChecks, TrendingUp } from "lucide-react";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { EDITORIAL } from "@/content/editorial";

const monthKey = (d: Date) => d.toISOString().slice(0, 7);
const monthName = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });

/**
 * Fantasy reading: this month's projections and start/sit calls, plus our
 * fantasy columns and draft guides. More pieces (written or generated) go here.
 */
export function FantasyBlog() {
  const k = monthKey(new Date());
  const month = monthName(k);
  const pieces = [
    { href: `/projections/${k}`, icon: TrendingUp, kind: "Projections", title: `${month} projections`, dek: "Expected fantasy points for every movie opening this month." },
    { href: `/projections/${k}#start-sit`, icon: ListChecks, kind: "Start or sit", title: `Who to start in ${month}`, dek: "Our starts, sleepers and fades for this month's lineups." },
    ...EDITORIAL.filter((p) => p.kind !== "Review").map((p) => ({ href: `/news/${p.slug}`, icon: ArrowUpRight, kind: p.kind, title: p.title, dek: p.dek })),
  ];
  return (
    <section className="space-y-3">
      <SectionLabel>Blog</SectionLabel>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pieces.map(({ href, icon: Icon, kind, title, dek }) => (
          <Link key={href} href={href} className="group flex flex-col rounded-2xl bg-card p-5 ring-1 ring-white/8 transition hover:ring-primary/50">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
              <Icon className="size-3.5" /> {kind}
            </p>
            <p className="mt-2 font-semibold leading-snug group-hover:underline">{title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{dek}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
