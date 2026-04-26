import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { DraftBoard } from "@/components/draft/DraftBoard";
import { Badge } from "@/components/ui/badge";
import { getDraftByGuild, getPicksWithMovies } from "@/services/draft/draft.service";
import { getGuildById } from "@/services/guild.service";
import { getAllMovies, getMoviesNotOnRoster } from "@/services/movie.service";
import { createClient } from "@/lib/supabase/server";
import { currentSeasonYear } from "@/utils/season";
import type { DraftBoardState } from "@/types";

interface Props {
  params: Promise<{ guildId: string }>;
}

export const metadata: Metadata = { title: "Draft" };

const MOCK_USER_ID = "mock-user-1";

export default async function DraftPage({ params }: Props) {
  const { guildId } = await params;
  const seasonYear = currentSeasonYear();
  const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

  let userId = MOCK_USER_ID;
  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  const [guild, draft] = await Promise.all([
    getGuildById(guildId),
    getDraftByGuild(guildId, seasonYear),
  ]);

  if (!guild) notFound();
  if (!draft) {
    return (
      <div>
        <PageHeader title="Draft" description={guild.name} />
        <p className="text-muted-foreground text-sm">No draft scheduled yet for this season.</p>
      </div>
    );
  }

  const [picks, availableMovies] = await Promise.all([
    getPicksWithMovies(draft.id),
    getMoviesNotOnRoster(guildId, seasonYear),
  ]);

  const currentPickIndex = picks.length;
  const criticCount = draft.draft_order.length;
  const totalPicks = draft.rounds * criticCount;
  const currentCriticId = draft.status === "active"
    ? draft.draft_order[currentPickIndex % criticCount]
    : "";

  const state: DraftBoardState = {
    draft,
    picks,
    currentPickIndex,
    currentCriticId,
    timeRemainingSeconds: draft.time_per_pick_seconds,
    availableMovies: availableMovies.map((m) => ({ ...m, stats: null })),
    isMyTurn: currentCriticId === userId,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Draft Board"
        description={`${guild.name} · Season ${seasonYear}`}
        actions={
          <Badge variant={draft.status === "active" ? "gold" : "secondary"} className="capitalize text-sm">
            {draft.status}
          </Badge>
        }
      />
      <div className="text-xs text-muted-foreground">
        Round {Math.floor(currentPickIndex / criticCount) + 1} of {draft.rounds} ·{" "}
        Pick {(currentPickIndex % criticCount) + 1} of {criticCount} ·{" "}
        {totalPicks - currentPickIndex} picks remaining
      </div>
      <DraftBoard state={state} currentUserId={userId} onPick={async () => {}} />
    </div>
  );
}
