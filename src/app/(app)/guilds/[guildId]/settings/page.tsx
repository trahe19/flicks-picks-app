import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EditGuildDialog } from "@/components/guild/EditGuildDialog";
import { DeleteGuildDialog } from "@/components/guild/DeleteGuildDialog";
import { InviteSection } from "@/components/guild/InviteSection";
import { ShareInvite } from "@/components/guild/ShareInvite";
import { LeaveGuildButton } from "@/components/guild/LeaveGuildButton";
import { LocalDateTime } from "@/components/draft/DraftCountdown";
import { getGuildWithCritics } from "@/services/guild.service";
import { getDraftByGuild } from "@/services/draft/draft.service";
import { getInvitationsForGuild } from "@/services/invitation.service";
import { createClient } from "@/lib/supabase/server";
import { PLAYOFF_POINTS, parseRules } from "@/utils/scoring-rules";
import { RosterRulesEditor, ScoringRulesEditor, TalentRulesEditor } from "@/components/guild/LeagueRulesEditor";
import { DEFAULT_TALENT, talentRounds } from "@/utils/talent";
import { DEFAULT_BENCH_SIZE, DEFAULT_MAX_STARTERS, rosterSizeFor, monthsRemaining } from "@/utils/lineup";

export const metadata: Metadata = { title: "League Settings" };

interface Props {
  params: Promise<{ guildId: string }>;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4 border-b py-2.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-1">
        <CardTitle className="text-sm">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className="pt-0">{children}</CardContent>
    </Card>
  );
}

export default async function GuildSettingsPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const isOwner = user.id === guild.owner_id;
  const [draft, invitations] = await Promise.all([
    getDraftByGuild(guildId, guild.season_year),
    isOwner ? getInvitationsForGuild(guildId) : Promise.resolve([]),
  ]);

  const bench = guild.bench_size ?? DEFAULT_BENCH_SIZE;
  const starters = guild.max_starters_per_month ?? DEFAULT_MAX_STARTERS;
  const draftStarted = draft?.status === "completed" || draft?.status === "active";
  const rosterSize = draftStarted ? guild.max_roster_size : rosterSizeFor(guild.season_year, clockFor(guild.sim_date), bench);
  const pick = draft ? (draft.time_per_pick_seconds < 60 ? `${draft.time_per_pick_seconds} seconds` : `${draft.time_per_pick_seconds / 60} min`) : "—";
  const { data: ownerProfile } = await supabase.from("profiles").select("display_name").eq("id", guild.owner_id).maybeSingle();

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader
        title="League Settings"
        description={isOwner ? "You're the commissioner. Edit what you need below." : "How this guild is set up."}
      />

      <Section title="Basics" action={isOwner ? <EditGuildDialog guild={guild} /> : undefined}>
        <Row label="Guild name" value={guild.name} />
        <Row label="Season" value={`${guild.season_year} (April–December releases, playoffs January–March)`} />
        <Row label="Critics" value={`${guild.critics.length} of 12`} />
        <Row label="Commissioner" value={ownerProfile?.display_name ?? "—"} />
      </Section>

      <Section
        title="Draft"
        action={
          isOwner && draft?.status === "pending" ? (
            <Link href={`/guilds/${guildId}/draft`} className="text-xs text-primary hover:underline">
              Edit in draft room
            </Link>
          ) : undefined
        }
      >
        <Row label="Type" value={<span className="capitalize">{guild.draft_format}</span>} />
        <Row
          label="Date"
          value={
            draft?.scheduled_at ? (
              <LocalDateTime iso={draft.scheduled_at} />
            ) : draft ? (
              "Not set"
            ) : (
              "Not scheduled yet"
            )
          }
        />
        <Row label="Status" value={<span className="capitalize">{draft?.status ?? "not scheduled"}</span>} />
        <Row label="Time per pick" value={pick} />
        <Row label="Order" value="Set by the commissioner in the draft room. Late joiners go to the end." />
        <Row
          label="Rounds"
          value={`${draftStarted && draft ? draft.rounds : rosterSize + talentRounds(guild)} (${rosterSize} movies${talentRounds(guild) ? ` + ${talentRounds(guild)} actors/directors` : ""})`}
        />
      </Section>

      <Section title="Roster & lineups">
        <RosterRulesEditor
          guildId={guildId}
          bench={bench}
          starters={starters}
          monthsLeft={draftStarted ? Math.max(0, guild.max_roster_size - bench) : monthsRemaining(guild.season_year, clockFor(guild.sim_date)).length}
          locked={!isOwner || draftStarted}
        />
        <Row label="Lineup lock" value="Each movie locks when it opens in theaters" />
        <Row label="Auto lineup" value="If you don't choose, your most anticipated movies start" />
      </Section>

      <Section title="Actors & directors">
        <TalentRulesEditor
          guildId={guildId}
          locked={!isOwner || draftStarted}
          initial={{
            enabled: guild.talent_enabled !== false,
            actor_slots: guild.actor_slots ?? DEFAULT_TALENT.actorSlots,
            director_slots: guild.director_slots ?? DEFAULT_TALENT.directorSlots,
            actor_picks: guild.actor_picks ?? DEFAULT_TALENT.actorPicks,
            director_picks: guild.director_picks ?? DEFAULT_TALENT.directorPicks,
          }}
        />
      </Section>

      <Section
        title="Scoring"
        action={
          <Link href="/how-to-play" className="text-xs text-primary hover:underline">
            How scoring works
          </Link>
        }
      >
        <Row label="Window" value="Starters' first 4 weeks in theaters (US numbers)" />
        <ScoringRulesEditor guildId={guildId} rules={parseRules(guild.scoring_config)} canEdit={isOwner} />
        {isOwner && (
          <p className="pt-2 text-xs text-muted-foreground">Changes apply to every month that isn&apos;t final yet. Finished months keep their scores.</p>
        )}
      </Section>

      <Section title="Vault & trades">
        <Row label="Vault Bucks" value={`$${guild.vault_budget ?? 100} per critic per season`} />
        <Row label="Bids" value="Blind. Settle every Wednesday morning. Ties go to the lower-ranked critic" />
        <Row label="Eligible movies" value="Only movies that haven't opened yet" />
        <Row label="Trades" value="1–3 movies each side, same number both ways" />
        <Row label="Trade review" value="24 hours after acceptance; the commissioner can veto" />
      </Section>

      <Section title="Playoffs">
        <Row label="Teams" value="Top 4 by record (top 2 in guilds under 6 critics)" />
        <Row label="Semifinal" value={`Globes & Noms: Golden Globe win ${PLAYOFF_POINTS.globeWin}, Oscar nomination ${PLAYOFF_POINTS.oscarNomination}`} />
        <Row label="Final" value={`Oscar Night: Oscar win ${PLAYOFF_POINTS.oscarWin}, Best Picture +${PLAYOFF_POINTS.bestPictureWin}`} />
        <Row label="Eligible movies" value="Only movies that started in their release month" />
        <Row label="Tie breaker" value="Higher seed" />
      </Section>

      {isOwner ? (
        <>
          <Section title="Invite critics">
            <ShareInvite inviteCode={guild.invite_code} />
          </Section>
          <InviteSection guildId={guildId} initialInvitations={invitations} />
          <Card className="border-destructive/30">
            <CardContent className="flex items-center justify-between gap-4 p-4 text-sm text-muted-foreground">
              <p>Delete the guild, its draft, rosters and matchups for everyone.</p>
              <DeleteGuildDialog guildId={guildId} guildName={guild.name} />
            </CardContent>
          </Card>
        </>
      ) : (
        !draft || draft.status === "pending" ? (
          <Card>
            <CardContent className="flex items-center justify-between gap-4 p-4 text-sm text-muted-foreground">
              <p>Changed your mind? You can leave until the draft starts.</p>
              <LeaveGuildButton guildId={guildId} />
            </CardContent>
          </Card>
        ) : null
      )}
    </div>
  );
}
