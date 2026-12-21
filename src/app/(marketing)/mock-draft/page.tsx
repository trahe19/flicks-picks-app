import type { Metadata } from "next";
import { getProjections } from "@/services/projections.service";
import { MockDraft, type MockMovie } from "@/components/draft/MockDraft";
import { releaseMonth } from "@/utils/lineup";
import { seasonMonths } from "@/utils/season";

export const metadata: Metadata = { title: "Mock draft" };
export const revalidate = 3600;

/** Free practice drafts for the upcoming season (or what's left of this one). */
export default async function MockDraftPage() {
  const now = new Date();
  const season = now.getUTCMonth() + 1 >= 12 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  const today = now.toISOString().slice(0, 10);
  const start = today > `${season}-04-01` ? today : `${season}-04-01`;
  const list = await getProjections(start, `${season}-12-31`);
  const pool: MockMovie[] = list
    .map((p) => ({ id: p.movie_id, title: p.title, poster_url: p.poster_url, release_date: p.release_date, points: p.points, month: releaseMonth(p.release_date, season) ?? 0 }))
    .filter((m) => m.month > 0);
  const months = seasonMonths().map((m) => m.month).filter((m) => pool.some((p) => p.month === m));
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <header>
        <h1 className="text-3xl font-black tracking-tight">Mock draft · {season}</h1>
        <p className="text-sm text-muted-foreground">Practice your draft against bots using our projections, then see your grade. Free and unlimited.</p>
      </header>
      {pool.length < 30 ? <p className="text-sm text-muted-foreground">Not enough {season} releases on file yet. Check back soon.</p> : <MockDraft pool={pool} months={months} storageKey={`mock-draft-${season}`} />}
    </div>
  );
}
