import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16 space-y-6 text-sm leading-relaxed text-muted-foreground">
      <h1 className="text-2xl font-semibold text-foreground">Terms of Use</h1>
      <p>Flicks Picks is a free game played for fun. There are no cash prizes, entry fees, or wagering.</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Be respectful — guild names and profiles must not be offensive.</li>
        <li>Movie data (box office, ratings, awards) comes from third-party sources and may be delayed or corrected; scores update accordingly.</li>
        <li>We may change game rules or scoring between seasons, and may remove accounts that abuse the service.</li>
        <li>The service is provided as-is, without warranties.</li>
      </ul>
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    </main>
  );
}
