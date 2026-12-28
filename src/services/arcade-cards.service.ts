/**
 * Pictures for Arcade posts in the Lobby: the GOAT team someone drafted, their Movie Quiz film strip,
 * and the lineup from a Monthly Challenge practice round. Built from the saved result, never the browser.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { ALL_TIME_MOVIES } from "@/content/all-time-movies";
import { getAllTimePosters, getPeoplePhotos } from "@/services/all-time.service";
import { parsePersonKey, slotLabel } from "@/utils/goat";
import { buildQuiz, QUIZ_LENGTH } from "@/utils/quiz";
import type { ArcadeVisual, CardTile } from "@/utils/arcade-visual";
export type { ArcadeVisual, CardTile, QuizStrip } from "@/utils/arcade-visual";

type Row = { id: string; user_id: string; game: string; round_key: string; detail: string | null; created_at: string };


export async function arcadeVisuals(rows: Row[]): Promise<Map<string, ArcadeVisual>> {
  const out = new Map<string, ArcadeVisual>();
  if (!rows.length) return out;
  const admin = createAdminClient();
  const needsPosters = rows.some((r) => r.game !== "monthly_practice");
  // Results and the poster list load together.
  const [{ data: results }, posters] = await Promise.all([
    admin
      .from("arcade_results")
      .select("user_id, game, round_key, score, picks, created_at")
      .in("user_id", [...new Set(rows.map((r) => r.user_id))])
      .in("round_key", [...new Set(rows.map((r) => r.round_key))]),
    needsPosters ? getAllTimePosters().catch(() => ({}) as Record<string, string>) : Promise.resolve({} as Record<string, string>),
  ]);
  const resultFor = (r: Row) =>
    (results ?? [])
      .filter((x) => x.user_id === r.user_id && x.game === r.game && x.round_key === r.round_key && x.created_at <= r.created_at)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];


  // GOAT teams
  const goatRows = rows.filter((r) => r.game === "goat_daily");
  const names = new Set<string>();
  for (const r of goatRows) {
    const picks = resultFor(r)?.picks as Record<string, string | null> | null;
    for (const v of Object.values(picks ?? {})) {
      const p = v ? parsePersonKey(v) : null;
      if (p) names.add(p.name);
    }
  }
  const photos = names.size ? await getPeoplePhotos([...names]).catch(() => ({}) as Record<string, { photo: string | null }>) : {};
  for (const r of goatRows) {
    const res = resultFor(r);
    const picks = res?.picks as Record<string, string | null> | null;
    if (!picks) continue;
    const tiles: CardTile[] = [];
    for (const [key, v] of Object.entries(picks)) {
      const s = { label: slotLabel(key) };
      if (!v) continue;
      const person = parsePersonKey(v);
      if (person) tiles.push({ label: s.label, title: person.name, image: photos[person.name]?.photo ?? null, person: true });
      else {
        const m = ALL_TIME_MOVIES.find((x) => x.id === v);
        if (m) tiles.push({ label: s.label, title: m.title, image: posters[m.id] ?? null });
      }
    }
    if (tiles.length) out.set(r.id, { goat: tiles, score: res ? Number(res.score) : null });
  }

  // Movie Quiz film strips (blurred art, so friends who haven't played aren't spoiled)
  const quizRows = rows.filter((r) => r.game === "quiz_daily");
  if (quizRows.length) {
    const days = [...new Set(quizRows.map((r) => r.round_key))];
    const { data: dayScores } = await admin.from("arcade_results").select("round_key, score").eq("game", "quiz_daily").in("round_key", days);
    for (const r of quizRows) {
      // Results are "●" right / "○" wrong (older ones used colored squares).
      const marks = [...(r.detail ?? "")].filter((c) => c === "●" || c === "○" || c === "🟩" || c === "🟥").map((c) => (c === "●" || c === "🟩" ? "●" : "○"));
      if (marks.length !== QUIZ_LENGTH) continue;
      const qs = buildQuiz(r.round_key, posters);
      const score = marks.filter((c) => c === "●").length;
      const others = (dayScores ?? []).filter((d) => d.round_key === r.round_key).map((d) => Number(d.score));
      const percentile = others.length > 1 ? Math.round((others.filter((s) => s <= score).length / others.length) * 100) : null;
      out.set(r.id, {
        quiz: { tiles: qs.map((q, i) => ({ kind: q.kind, image: q.image, correct: marks[i] === "●" })), score, percentile },
      });
    }
  }

  // Monthly Challenge practice lineups
  const practiceRows = rows.filter((r) => r.game === "monthly_practice");
  if (practiceRows.length) {
    const keys = new Set<string>();
    for (const r of practiceRows) for (const p of (resultFor(r)?.picks as Array<{ slot: string; key: string }> | null) ?? []) keys.add(p.key);
    const movieIds = [...keys].filter((k) => k.startsWith("movie:")).map((k) => k.slice(6));
    const personIds = [...keys].filter((k) => !k.startsWith("movie:")).map((k) => k.split(":")[1]);
    const [{ data: movies }, { data: people }] = await Promise.all([
      movieIds.length ? admin.from("movies").select("id, title, poster_url").in("id", movieIds) : Promise.resolve({ data: [] as Array<{ id: string; title: string; poster_url: string | null }> }),
      personIds.length ? admin.from("people").select("id, name, profile_url").in("id", personIds) : Promise.resolve({ data: [] as Array<{ id: string; name: string; profile_url: string | null }> }),
    ]);
    for (const r of practiceRows) {
      const res = resultFor(r);
      const picks = (res?.picks as Array<{ slot: string; key: string }> | null) ?? [];
      const tiles: CardTile[] = picks.flatMap((p) => {
        const [kind, id] = p.key.split(":");
        if (kind === "movie") {
          const m = movies?.find((x) => x.id === id);
          return m ? [{ label: "Movie", title: m.title, image: m.poster_url }] : [];
        }
        const person = people?.find((x) => x.id === id);
        return person ? [{ label: kind === "director" ? "Director" : "Actor", title: person.name, image: person.profile_url, person: true }] : [];
      });
      if (tiles.length) out.set(r.id, { lineup: tiles, score: res ? Number(res.score) : null });
    }
  }
  return out;
}
