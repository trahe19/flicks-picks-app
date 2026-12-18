import type { Metadata } from "next";
import { Info } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { NewsBoard } from "@/components/news/NewsBoard";
import { TrailerRail } from "@/components/news/TrailerRail";
import { getNews } from "@/services/news.service";
import { getUpcomingTrailers } from "@/services/trailers.service";

export const metadata: Metadata = {
  title: "News",
  description: "Movie and celebrity news, box office, awards and trailers: your scouting report for the draft.",
};

export const revalidate = 1800; // feeds refresh every 30 minutes

export default async function NewsPage() {
  const [news, trailers] = await Promise.all([getNews(), getUpcomingTrailers(8)]);

  return (
    <main className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "var(--neon-cyan)" }}>The scouting report</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">Movie news</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Box office, awards, casting and trailers from around Hollywood. Headlines that mention a movie in the draft pool
            are tagged <span className="font-semibold text-[var(--neon-cyan)]">Fantasy impact</span>.
          </p>
        </div>
        <Logo variant="stacked" width={150} className="hidden sm:block" />
      </header>

      <TrailerRail trailers={trailers} />

      {news.isPlaceholder && (
        <p className="flex items-center gap-2 rounded-lg border border-[var(--neon-gold)]/30 bg-[var(--neon-gold)]/5 px-4 py-2 text-xs text-muted-foreground">
          <Info className="size-4 shrink-0" style={{ color: "var(--neon-gold)" }} />
          Showing sample stories. Live headlines load here when the news feeds are reachable.
        </p>
      )}

      <NewsBoard items={news.items} />

      {news.sources.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Headlines and excerpts from {news.sources.join(", ")}. Every story links to the original article.
        </p>
      )}
    </main>
  );
}
