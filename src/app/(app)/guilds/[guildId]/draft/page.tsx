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
import { DraftRealtimeSync } from "@/components/draft/DraftRealtimeSync";
import { Badge } from "@/components/ui/badge";
import { getDraftByGuild, getPicksWithMovies } from "@/services/draft/draft.service";
import { getGuildById } from "@/services/guild.service";
import { getDraftPool } from "@/services/movie.service";
import { getProfilesByIds } from "@/services/auth.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { getCriticForPickIndex, getPickSecondsRemaining } from "@/utils/draft-board.utils";
import type { DraftBoardState } from "@/types";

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
      </div>
    );
  }

  const talentOn = guild.talent_enabled !== false && talentRounds(guild) > 0;
  const [picks, moviePool, talentPool] = await Promise.all([
    getPicksWithMovies(draft.id),
    getDraftPool(draft.id, seasonYear, clockFor(guild.sim_date)),
    talentOn && draft.status === "active" ? getTalentPool(seasonYear, clockFor(guild.sim_date)) : Promise.resolve([]),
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
  const availableMovies = [
    ...(movieFull ? [] : moviePool),
    ...talentPool.filter((t) => !draftedKeys.has(t.id) && !(t.id.startsWith("actor:") && actorFull) && !(t.id.startsWith("director:") && directorFull)),
  ];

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
      <PageHeader
        title={draft.status === "completed" ? "Draft Results" : "Draft Room"}
        className={draft.status === "completed" ? undefined : "hidden lg:flex"}
        actions={
          draft.status === "completed" ? (
            <Link href={`/guilds/${guildId}/draft/grades`} className="rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent">
              Draft grades
            </Link>
          ) : (
          <Badge
            variant={draft.status === "active" ? "gold" : "secondary"}
            className="capitalize text-sm"
          >
            {draft.status}
          </Badge>
          )
        }
      />
      <DraftBoardClient
        state={state}
        currentUserId={userId}
        draftId={draft.id}
        guildId={guildId}
        guildName={guild.name}
        talentSlots={talentOn ? { actor: guild.actor_picks ?? DEFAULT_TALENT.actorPicks, director: guild.director_picks ?? DEFAULT_TALENT.directorPicks } : undefined}
      />
    </div>
  );
}
