import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/layout/EmptyState";
import { Film } from "lucide-react";
import { LineupBoard } from "@/components/gameplay/LineupBoard";
import { getGuildWithCritics } from "@/services/guild.service";
import { getLineup } from "@/services/lineup.service";
import { createClient } from "@/lib/supabase/server";
import { seasonMonths } from "@/utils/season";

export const metadata: Metadata = { title: "My Lineup" };

interface Props {
  params: Promise<{ guildId: string }>;
}

export default async function LineupPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const view = await getLineup(guildId, user.id);
  const now = new Date();
  const currentMonth = now.getUTCMonth() + 1;
  const order = seasonMonths().map((m) => m.month);
  const thisYear = now.getUTCFullYear();
  const pastMonths =
    guild.season_year < thisYear ? order : guild.season_year > thisYear ? [] : order.filter((m) => m < currentMonth);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Lineup"
        description="Each month, up to 3 of your movies that release that month start and score. Pick who starts before they hit theaters."
      />
      {view.rosterCount === 0 ? (
        <EmptyState
          icon={Film}
          title="No movies yet"
          description="Your lineup fills in after the draft."
          action={
            <Link href={`/guilds/${guildId}/draft`} className="text-sm underline underline-offset-2">
              Go to the draft
            </Link>
          }
        />
      ) : (
        <LineupBoard guildId={guildId} view={view} currentMonth={currentMonth} pastMonths={pastMonths} />
      )}
    </div>
  );
}
