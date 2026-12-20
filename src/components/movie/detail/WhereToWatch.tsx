import { Tv } from "lucide-react";
import { getWatchProviders, type WatchProvider } from "@/lib/tmdb/client";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";

const LOGO = (path: string) => `https://image.tmdb.org/t/p/w92${path}`;

/**
 * Where a movie is streaming (or can be rented/bought) in the US right now.
 * Data from JustWatch via TMDB, which requires the attribution line below.
 * Renders nothing if there's no data (e.g. still in theaters).
 */
export async function WhereToWatch({ tmdbId, title }: { tmdbId: number | null; title: string }) {
  if (!tmdbId || USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return null;
  const p = await getWatchProviders(tmdbId).catch(() => null);
  if (!p || (!p.stream.length && !p.rent.length && !p.buy.length)) return null;
  // Rent and buy usually overlap; show buy-only stores once.
  const rentIds = new Set(p.rent.map((x) => x.provider_id));
  const buyOnly = p.buy.filter((x) => !rentIds.has(x.provider_id));

  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <Tv className="size-5 text-primary" /> Where to watch
      </h2>
      <div className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-white/8">
        {p.stream.length > 0 ? <Row label="Streaming" items={p.stream} link={p.link} title={title} /> : <p className="text-sm text-muted-foreground">Not streaming on a subscription right now.</p>}
        {p.rent.length > 0 && <Row label="Rent" items={p.rent.slice(0, 6)} link={p.link} title={title} />}
        {buyOnly.length > 0 && <Row label="Buy" items={buyOnly.slice(0, 6)} link={p.link} title={title} />}
        <p className="text-[11px] text-muted-foreground">
          US availability. Streaming data from{" "}
          <a href="https://www.justwatch.com" target="_blank" rel="noopener noreferrer" className="underline">JustWatch</a>.
        </p>
      </div>
    </section>
  );
}

function Row({ label, items, link, title }: { label: string; items: WatchProvider[]; link: string | null; title: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="w-20 text-sm text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-2">
        {items.map((x) => {
          const logo = (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={LOGO(x.logo_path)} alt={x.provider_name} title={x.provider_name} className="size-10 rounded-lg ring-1 ring-white/10" />
          );
          return link ? (
            <a key={x.provider_id} href={link} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${title} on ${x.provider_name}`} className="transition hover:scale-105">
              {logo}
            </a>
          ) : (
            <span key={x.provider_id}>{logo}</span>
          );
        })}
      </div>
    </div>
  );
}
