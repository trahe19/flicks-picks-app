import Link from "next/link";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { EDITORIAL } from "@/content/editorial";

const monthKey = (d: Date) => d.toISOString().slice(0, 7);
const monthName = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });

/**
 * Fantasy reading as picture cards: this month's projections and start/sit calls, plus our columns
 * and guides. Images come from the season's biggest upcoming movies.
 */
export function FantasyBlog({ images, showLink = true }: { images: string[]; showLink?: boolean }) {
  const k = monthKey(new Date());
  const month = monthName(k);
  const pieces = [
    { href: `/projections/${k}`, kind: "Projections", title: `${month} projections` },
    { href: `/projections/${k}#start-sit`, kind: "Start or sit", title: `Who to start in ${month}` },
    { href: "/indie", kind: "Indie Spotlight", title: "Sleeper picks from the small releases" },
    ...EDITORIAL.filter((p) => p.kind !== "Review").map((p) => ({ href: `/news/${p.slug}`, kind: p.kind, title: p.title })),
  ];
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <SectionLabel>Read before you set your lineup</SectionLabel>
        {showLink && <Link href="/fantasy-news" className="text-sm text-primary hover:underline">Fantasy news →</Link>}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {pieces.map(({ href, kind, title }, i) => (
          <Link key={href} href={href} className="group relative flex h-44 items-end overflow-hidden rounded-2xl bg-card ring-1 ring-white/10 transition hover:ring-primary/60">
            {images[i] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={images[i]} alt="" className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105" />
            )}
            <div className="absolute inset-0 bg-linear-to-t from-black via-black/60 to-black/10" />
            <div className="relative p-4">
              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">{kind}</span>
              <p className="mt-2 text-lg font-semibold leading-snug text-white group-hover:underline">{title}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
