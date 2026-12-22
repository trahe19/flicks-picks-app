import Link from "next/link";
import { Crown, Gem } from "lucide-react";
import { tierFor } from "@/utils/goat";
import { cn } from "@/lib/utils";

/**
 * The FlicksPicks 100 list UI. Deliberately quiet: rank, picture, name, one score.
 * The details (IMDb, Rotten Tomatoes, Oscars…) live on each movie/person page.
 */
export interface GreatsItem {
  key: string;
  /** Rank shown in this list (era lists re-rank). */
  rank: number;
  /** Rank on the all-eras list, which decides Platinum/Gold. */
  globalRank: number | null;
  title: string;
  sub: string;
  image: string | null;
  href: string | null;
  score: number;
  round?: boolean;
}

export function GreatsList({ items, showBands }: { items: GreatsItem[]; showBands: boolean }) {
  if (!items.length) return <p className="text-center text-sm text-muted-foreground">Nothing qualifies here yet.</p>;
  if (!showBands) return <Rows items={items} />;
  const platinum = items.filter((i) => i.rank <= 10);
  const gold = items.filter((i) => i.rank > 10 && i.rank <= 25);
  const rest = items.filter((i) => i.rank > 25);
  return (
    <div className="space-y-14">
      <Band tier="platinum" title="Platinum" range="1–10">
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-5">
          {platinum.map((i) => (
            <Card key={i.key} item={i} />
          ))}
        </div>
      </Band>
      {gold.length > 0 && (
        <Band tier="gold" title="Gold" range="11–25">
          <Rows items={gold} />
        </Band>
      )}
      {rest.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-medium text-muted-foreground">The rest of the list · 26–{rest[rest.length - 1].rank}</h2>
          <Rows items={rest} />
        </section>
      )}
    </div>
  );
}

function Band({ tier, title, range, children }: { tier: "platinum" | "gold"; title: string; range: string; children: React.ReactNode }) {
  const Icon = tier === "platinum" ? Gem : Crown;
  return (
    <section className="space-y-5">
      <div className="flex items-center gap-3">
        <Icon className={cn("size-5", tier === "platinum" ? "text-slate-200" : "text-amber-300")} />
        <h2
          className={cn(
            "font-[family-name:var(--font-display)] text-3xl font-semibold",
            tier === "platinum"
              ? "bg-linear-to-r from-slate-100 via-white to-slate-400 bg-clip-text text-transparent"
              : "bg-linear-to-r from-amber-200 to-yellow-500 bg-clip-text text-transparent",
          )}
        >
          {title}
        </h2>
        <span className="text-sm text-muted-foreground">{range}</span>
        <div className={cn("h-px flex-1", tier === "platinum" ? "bg-slate-200/20" : "bg-amber-300/20")} />
      </div>
      {children}
    </section>
  );
}

function Wrap({ href, className, children }: { href: string | null; className?: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

function Picture({ item, className }: { item: GreatsItem; className?: string }) {
  return (
    <div className={cn("overflow-hidden bg-white/5", item.round ? "rounded-full" : "rounded-lg", className)}>
      {item.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image} alt={item.title} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center p-1 text-center text-[10px] font-semibold leading-tight text-muted-foreground">{item.title}</div>
      )}
    </div>
  );
}

/** Platinum: big poster cards with an oversized rank numeral. */
function Card({ item }: { item: GreatsItem }) {
  return (
    <Wrap href={item.href} className="group block">
      <div className="relative">
        <Picture
          item={item}
          className={cn(
            item.round ? "aspect-square" : "aspect-[2/3]",
            "w-full ring-2 ring-slate-100/80 shadow-[0_0_36px_rgba(226,232,240,0.25)] transition group-hover:-translate-y-1",
          )}
        />
        <span className="absolute -bottom-4 -left-2 font-[family-name:var(--font-display)] text-6xl font-semibold leading-none text-white [text-shadow:0_4px_18px_rgba(0,0,0,0.8)]">
          {item.rank}
        </span>
      </div>
      <p className="mt-6 line-clamp-2 font-semibold leading-tight group-hover:underline">{item.title}</p>
      <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{item.sub}</span>
        <span className="shrink-0 text-sm font-bold tabular-nums text-slate-100">{Math.round(item.score)} pts</span>
      </p>
    </Wrap>
  );
}

/** Everything else: one clean row each. */
function Rows({ items }: { items: GreatsItem[] }) {
  return (
    <ol className="divide-y divide-white/6">
      {items.map((i) => {
        const tier = i.globalRank ? tierFor(i.globalRank) : null;
        return (
          <li key={i.key}>
            <Wrap href={i.href} className="group flex items-center gap-4 py-3 transition hover:bg-white/[0.02]">
              <span className="w-10 text-right font-[family-name:var(--font-display)] text-2xl font-semibold tabular-nums text-muted-foreground">{i.rank}</span>
              <Picture
                item={i}
                className={cn(
                  i.round ? "size-11" : "h-14 w-10",
                  "shrink-0",
                  tier === "platinum" && "ring-2 ring-slate-100/80",
                  tier === "gold" && "ring-2 ring-amber-300/80",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold group-hover:underline">{i.title}</p>
                <p className="truncate text-xs text-muted-foreground">{i.sub}</p>
              </div>
              {tier && (
                <span className={cn("hidden text-xs font-semibold sm:inline", tier === "platinum" ? "text-slate-200" : "text-amber-300")}>
                  {tier === "platinum" ? "Platinum" : "Gold"}
                </span>
              )}
              <span className="w-16 text-right text-lg font-bold tabular-nums">{Math.round(i.score)}<span className="ml-0.5 text-xs font-medium text-muted-foreground">pts</span></span>
            </Wrap>
          </li>
        );
      })}
    </ol>
  );
}
