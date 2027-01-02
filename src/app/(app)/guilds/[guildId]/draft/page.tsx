import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTalentPool } from "@/services/draft/talent-pool.service";
import { DEFAULT_TALENT, talentRounds } from "@/utils/talent";
import { PageHeader } from "@/components/layout/PageHeader";
import { DraftBoardClient } from "./DraftBoardClient";
import { DraftPendingScreen } from "@/components/draft/DraftPendingScreen";
import { SchedulePreview } from "@/components/matchup/SchedulePreview";
import { HowToWin } from "@/components/guild/HowToWin";
import { DraftRealtimeSync } from "@/components/draft/DraftRealtimeSync";
import { getDraftByGuild, getPicksWithMovies } from "@/services/draft/draft.service";
import { getGuildById } from "@/services/guild.service";
import { getDraftPool } from "@/services/movie.service";
import { getProfilesByIds } from "@/services/auth.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { getCriticForPickIndex, getPickSecondsRemaining } from "@/utils/draft-board.utils";
import type { DraftBoardState } from "@/types";
import { unstable_cache } from "next/cache";

/**
 * The season's actors and directors, cached for a few minutes: the draft page reloads after every
 * pick, and this list doesn't change between picks (drafted ones are filtered out below).
 */
const cachedTalentPool = unstable_cache(
  async (season: number, clockIso: string) => getTalentPool(season, new Date(clockIso)),
  ["draft-talent-pool-v1"],
  { revalidate: 300 },
);

/**
 * Projected FlicksPoints for everything draftable, cached per draft. A pick doesn't change anyone's
 * projection, so this is worked out once instead of on every reload (it was most of the wait).
 * Ids it doesn't know yet just get worked out fresh.
 */
const cachedProjections = unstable_cache(
  async (season: number, clockIso: string, asAnticipated: boolean) => {
    const { projectMovies, projectTalent } = await import("@/services/projections.service");
    const { POOL_FILTER, POOL_MIN_POPULARITY } = await import("@/services/movie.service");
    const { draftPoolStart, seasonWindow } = await import("@/utils/season");
    const clock = new Date(clockIso);
    const from = draftPoolStart(season, clock);
    const to = seasonWindow(season).to;
    // The whole season pool (drafted or not), so the answer stays the same pick after pick.
    const { data: movies } = await createAdminClient()
      .from("movies")
      .select("id")
      .gte("release_date", from)
      .lte("release_date", to)
      .gte("popularity", POOL_MIN_POPULARITY)
      .or(POOL_FILTER)
      .order("popularity", { ascending: false })
      .limit(400);
    const talent = await getTalentPool(season, clock).catch(() => []);
    const people = talent.map((t) => ({ role: t.talent.role, person_id: t.talent.person_id }));
    const [mp, tp] = await Promise.all([
      projectMovies((movies ?? []).map((m) => m.id), { asAnticipated }).catch(() => new Map<string, number>()),
      projectTalent(people, clockIso, `${season}-12-31`, { asAnticipated }).catch(() => new Map<string, number>()),
    ]);
    return { ...Object.fromEntries(mp), ...Object.fromEntries(tp) } as Record<string, number>;
  },
  ["draft-projections-v2"],
  { revalidate: 1800 },
);

interface Props {
  params: Promise<{ guildId: string }>;
}

export const metadata: Metadata = { title: "Draft" };

export default async function DraftPage({ params }: Props) {
  const { guildId } = await params;
  const isMock = USE_MOCK;

  let userId = MOCK_USER_ID;
  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const seasonYear = guild.season_year;
  const draft = await getDraftByGuild(guildId, seasonYear);

  // No draft for this season yet
  if (!draft) {
    return (
      <div className="space-y-4">
        <PageHeader title="Draft" description={guild.name} />
        <p className="text-muted-foreground text-sm">No draft scheduled yet for this season.</p>
      </div>
    );
  }

  const participants = await getProfilesByIds(draft.draft_order);

  // Pending draft — show lobby/start screen
  if (draft.status === "pending") {
    const isOwner = guild.owner_id === userId;
    return (
      <div className="space-y-4">
        <PageHeader
          title="Draft Room"
          actions={
            <Link href="/mock-draft" className="rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent">
              Practice: mock draft
            </Link>
          }
        />
        {/* Flip every critic into the live room as soon as the owner starts */}
        <DraftRealtimeSync draftId={draft.id} />
        <DraftPendingScreen
          draft={draft}
          guildId={guildId}
          guildName={guild.name}
          participants={participants}
          isOwner={isOwner}
          draftUrl={`${process.env.NEXT_PUBLIC_SITE_URL ?? "https://flicks-picks-app.vercel.app"}/guilds/${guildId}/draft`}
        />
        <HowToWin scoringConfig={guild.scoring_config} talentOn={guild.talent_enabled !== false} maxStarters={guild.max_starters_per_month ?? 2} defaultOpen />
        <SchedulePreview guildId={guildId} seasonYear={seasonYear} simDate={guild.sim_date ?? null} isSimulation={guild.is_simulation === true} viewerId={userId} />
      </div>
    );
  }

  const talentOn = guild.talent_enabled !== false && talentRounds(guild) > 0;
  const [picks, moviePool, talentPool] = await Promise.all([
    getPicksWithMovies(draft.id),
    getDraftPool(draft.id, seasonYear, clockFor(guild.sim_date)),
    talentOn && draft.status === "active" ? cachedTalentPool(seasonYear, clockFor(guild.sim_date).toISOString().slice(0, 10)) : Promise.resolve([]),
  ]);
  // Drafted talent stays out of the pool (getDraftPool already drops drafted movies).
  const draftedKeys = new Set(picks.map((p) => p.movie?.id));
  // Once you've filled your movie, actor or director picks, those drop out of your pool, so
  // Draft only shows on things you can still take.
  const mine = picks.filter((p) => p.critic_id === userId);
  const fullRole = (role: "actor" | "director", limit: number) => mine.filter((p) => p.movie?.id?.startsWith(`${role}:`)).length >= limit;
  // (Dynasty seasons after the first: one actor and one director; kept players aren't in the pool.)
  const { draftTalentPicks, keptTalentKeys } = await import("@/services/dynasty.service");
  const admin = createAdminClient();
  const [tp, kept] = await Promise.all([
    draftTalentPicks(admin, guild, seasonYear),
    guild.dynasty ? keptTalentKeys(admin, guildId, seasonYear) : Promise.resolve(new Set<string>()),
  ]);
  for (const k of kept) draftedKeys.add(k);
  const actorFull = fullRole("actor", tp.actor);
  const directorFull = fullRole("director", tp.director);
  const actorPicks = talentOn ? tp.actor : 0;
  const directorPicks = talentOn ? tp.director : 0;
  const movieFull = mine.filter((p) => p.movie?.id && !p.movie.id.includes(":")).length >= Math.max(0, draft.rounds - actorPicks - directorPicks);
  const pool = [
    ...(movieFull ? [] : moviePool),
    ...talentPool.filter((t) => !draftedKeys.has(t.id) && !(t.id.startsWith("actor:") && actorFull) && !(t.id.startsWith("director:") && directorFull)),
  ];
  // Projected FlicksPoints for everything in the pool, so the list runs in projection order.
  let availableMovies = pool;
  if (draft.status === "active" && pool.length) {
    const from = clockFor(guild.sim_date).toISOString().slice(0, 10);
    const to = `${seasonYear}-12-31`;
    // A replayed season projects from what was anticipated back then, not how movies turned out.
    const asAnticipated = guild.is_simulation === true || from < new Date().toISOString().slice(0, 10);
    let proj = await cachedProjections(seasonYear, from, asAnticipated).catch(() => ({} as Record<string, number>));
    // Anything the cached list doesn't cover (rare: a movie added mid-draft) is worked out now.
    const missing = pool.filter((m) => proj[m.id] === undefined);
    if (missing.length) {
      const { projectMovies, projectTalent } = await import("@/services/projections.service");
      const people = missing
        .map((m) => m.id.match(/^(actor|director):(.+)$/))
        .filter((x): x is RegExpMatchArray => !!x)
        .map((x) => ({ role: x[1] as "actor" | "director", person_id: x[2] }));
      const [mp, tp2] = await Promise.all([
        projectMovies(missing.filter((m) => !m.id.includes(":")).map((m) => m.id), { asAnticipated }).catch(() => new Map<string, number>()),
        projectTalent(people, from, to, { asAnticipated }).catch(() => new Map<string, number>()),
      ]);
      proj = { ...proj, ...Object.fromEntries(mp), ...Object.fromEntries(tp2) };
    }
    // A replayed season only knows what had happened by its date: no box office, reviews or awards
    // for movies that hadn't opened yet.
    availableMovies = pool.map((m) => ({
      ...m,
      projected: proj[m.id] ?? 0,
      ...(asAnticipated && (!m.release_date || m.release_date > from) ? { stats: null } : {}),
    }));
  }

  // Practice seasons: movie pages open as of the season's date (results it hasn't reached stay hidden).
  const clockDay = clockFor(guild.sim_date).toISOString().slice(0, 10);
  const simAsOf = clockDay < new Date().toISOString().slice(0, 10) ? clockDay : undefined;

  const currentPickIndex = picks.length;

  // Use the correct snake/linear strategy for whose turn it is
  const currentCriticId = draft.status === "active"
    ? getCriticForPickIndex(currentPickIndex, draft)
    : "";

  const state: DraftBoardState = {
    draft,
    picks,
    currentPickIndex,
    currentCriticId,
    timeRemainingSeconds: getPickSecondsRemaining(draft, picks),
    availableMovies,
    isMyTurn: currentCriticId === userId,
    participants,
  };

  return (
    <div className="space-y-4">
      {/* In a live draft the status bar says everything; the header only returns for the results. */}
      {draft.status === "completed" && (
        <PageHeader
          title="Draft Results"
          actions={
            <Link href={`/guilds/${guildId}/draft/grades`} className="rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent">
              Draft grades
            </Link>
          }
        />
      )}
      <DraftBoardClient
        state={state}
        currentUserId={userId}
        draftId={draft.id}
        guildId={guildId}
        guildName={guild.name}
        talentSlots={talentOn ? { actor: guild.actor_picks ?? DEFAULT_TALENT.actorPicks, director: guild.director_picks ?? DEFAULT_TALENT.directorPicks } : undefined}
        benchSize={guild.bench_size ?? 3}
        asOf={simAsOf}
      />
    </div>
  );
}
