import type { Metadata } from "next";
import { Info } from "lucide-react";
import { NewsFeed } from "@/components/news/NewsFeed";
import { TrailerRail } from "@/components/news/TrailerRail";
import { getNews } from "@/services/news.service";
import { getUpcomingTrailers } from "@/services/trailers.service";
import { getCrewReviews } from "@/services/crew-reviews.service";
import { EDITORIAL } from "@/content/editorial";

export const metadata: Metadata = {
  title: "News",
  description: "Crew reviews, draft guides and the latest movie news: your scouting report for the draft.",
};

export const revalidate = 1800; // feeds refresh every 30 minutes

export default async function NewsPage() {
  const [news, trailers, reviews] = await Promise.all([getNews(), getUpcomingTrailers(8), getCrewReviews(4)]);

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <header className="mb-6 border-b border-white/10 pb-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">The scouting report</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight">FlicksPicks News</h1>
        <p className="mt-2 text-muted-foreground">Our reviews and draft guides, plus the movie headlines that move your roster.</p>
      </header>

      {news.isPlaceholder && (
        <p className="mb-4 flex items-center gap-2 rounded-lg border border-[var(--neon-gold)]/30 bg-[var(--neon-gold)]/5 px-4 py-2 text-xs text-muted-foreground">
          <Info className="size-4 shrink-0" style={{ color: "var(--neon-gold)" }} />
          Showing sample stories. Live headlines load here when the news feeds are reachable.
        </p>
      )}

      <NewsFeed items={news.items} posts={EDITORIAL} reviews={reviews} trailers={<TrailerRail trailers={trailers} />} />

      {news.sources.length > 0 && (
        <p className="mt-8 text-center text-xs text-muted-foreground">
          Headlines from {news.sources.join(", ")}. Every story links to the original article.
        </p>
      )}
    </main>
  );
}
