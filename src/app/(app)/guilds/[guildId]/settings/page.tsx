import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DraftTypePicker } from "@/components/guild/DraftTypePicker";
import { EmblemPicker } from "@/components/guild/EmblemPicker";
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
import { parseRules } from "@/utils/scoring-rules";
import { LeagueSwitch, RosterRulesEditor, ScoringRulesEditor, TalentRulesEditor } from "@/components/guild/LeagueRulesEditor";
import { playoffFormat } from "@/utils/playoffs";
import { isPremium } from "@/services/premium.service";
import { DEFAULT_TALENT, talentRounds } from "@/utils/talent";
import { DEFAULT_BENCH_SIZE, DEFAULT_MAX_STARTERS, rosterSizeFor, monthsRemaining } from "@/utils/lineup";

export const metadata: Metadata = { title: "Guild Settings" };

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

const SECTIONS = [
  { id: "basics", label: "Basics" },
  { id: "draft", label: "Draft" },
  { id: "roster", label: "Roster" },
  { id: "talent", label: "Actors & directors" },
  { id: "scoring", label: "Scoring" },
  { id: "vault", label: "Vault & trades" },
  { id: "playoffs", label: "Playoffs" },
];

function Section({ id, title, action, children }: { id?: string; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-32">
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
  const { data: ownerRaw } = await supabase.from("profiles").select("display_name, username" as "display_name").eq("id", guild.owner_id).maybeSingle();
  const ownerProfile = ownerRaw as unknown as { display_name: string | null; username: string | null } | null;
  const ownerPremium = isOwner && (await isPremium(user.id));

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader
        title="Guild Settings"
        description={isOwner ? "You're the commissioner. Edit what you need below." : "How this guild is set up."}
      />

      {/* Jump to a section */}
      <nav className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 flex gap-1.5 overflow-x-auto bg-background px-4 py-2  sm:mx-0 sm:rounded-full sm:px-2">
        {[...SECTIONS, ...(isOwner && !draftStarted ? [{ id: "invite", label: "Invite" }] : [])].map((x) => (
          <a key={x.id} href={`#${x.id}`} className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-xs font-medium text-muted-foreground hover:border-primary/60 hover:text-foreground">
            {x.label}
          </a>
        ))}
      </nav>

      <Section id="basics" title="Basics" action={isOwner ? <EditGuildDialog guild={guild} /> : undefined}>
        <Row label="Guild name" value={guild.name} />
        <Row label="Emblem" value={<EmblemPicker guildId={guildId} current={(guild as { emblem?: string | null }).emblem ?? null} canEdit={isOwner} />} />
        <Row label="Season" value={`${guild.season_year} (April–December releases, playoffs January–March)`} />
        <Row label="Critics" value={`${guild.critics.length} of 12`} />
        <Row label="Commissioner" value={ownerProfile?.username ? `@${ownerProfile.username}` : ownerProfile?.display_name ?? "—"} />
      </Section>

      <Section
        id="draft"
        title="Draft"
        action={
          isOwner && draft?.status === "pending" ? (
            <Link href={`/guilds/${guildId}/draft`} className="text-xs text-primary hover:underline">
              Edit in draft room
            </Link>
          ) : undefined
        }
      >
        <Row label="Type" value={<DraftTypePicker guildId={guildId} initial={guild.draft_format} canEdit={isOwner && !draftStarted} />} />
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

      <Section id="roster" title="Roster & lineups">
        <RosterRulesEditor
          guildId={guildId}
          bench={bench}
          starters={starters}
          monthsLeft={draftStarted ? Math.max(0, guild.max_roster_size - bench) : monthsRemaining(guild.season_year, clockFor(guild.sim_date)).length}
          locked={!isOwner || draftStarted}
        />
        <Row label="Lineup lock" value="Each movie locks when it opens in theaters" />
        <LeagueSwitch
          guildId={guildId}
          setting="auto_fill"
          label="Auto-fill empty spots"
          description={`On: if a critic doesn't set a lineup, their most anticipated movies and talent start. Off: an empty spot scores nothing (critics get a reminder before each month).${isOwner && !ownerPremium ? " Turning it off is part of Premium." : ""}`}
          initial={guild.auto_fill ?? true}
          canEdit={isOwner && (ownerPremium || guild.auto_fill === false)}
        />
      </Section>

      <Section id="seasons" title="Seasons">
        <LeagueSwitch
          guildId={guildId}
          setting="dynasty"
          label="Dynasty"
          description="On: when a season ends, every actor and director stays on their team, movies are drafted fresh, each team can hold one future movie in a bench spot, and the new season opens with a rookie draft (worst record picks first). Off: every season starts from scratch. Set when the guild forms; locked once the draft starts."
          initial={guild.dynasty ?? false}
          canEdit={isOwner && !draftStarted}
        />
      </Section>

      <Section id="talent" title="Actors & directors">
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
        id="scoring"
        title="Scoring"
        action={
          <Link href="/how-to-play" className="text-xs text-primary hover:underline">
            How scoring works
          </Link>
        }
      >
        <Row label="Window" value="Starters' first 4 weeks in theaters (US numbers)" />
        <ScoringRulesEditor guildId={guildId} rules={parseRules(guild.scoring_config)} canEdit={isOwner && ownerPremium && !draftStarted} />
        {draftStarted && <p className="pt-2 text-xs text-muted-foreground">Scoring and bonuses are set when the guild forms and locked once the draft starts.</p>}
        {isOwner && !ownerPremium && (
          <p className="pt-2 text-xs text-muted-foreground">
            Custom scoring is part of{" "}
            <Link href="/premium" className="text-primary hover:underline">
              Premium
            </Link>
            . Every guild plays the standard rules above.
          </p>
        )}
      </Section>

      <Section id="vault" title="Vault & trades">
        <Row label="Vault Bucks" value={`$${guild.vault_budget ?? 100} per critic per season`} />
        <Row label="Bids" value="Blind. Settle every Wednesday morning. Ties go to the lower-ranked critic" />
        <Row label="Pickups" value="Movies that haven't opened yet, and actors or directors with a movie still to come this season" />
        <Row label="Trades" value="Movies, actors and directors, uneven trades allowed if both rosters have room" />
        <LeagueSwitch
          guildId={guildId}
          setting="trade_bucks"
          label="Vault Bucks in trades"
          description="Critics can add Vault Bucks to sweeten a trade. Set when the guild forms; locked once the draft starts."
          initial={guild.trade_bucks ?? true}
          canEdit={isOwner && !draftStarted}
        />
        <Row label="Trade review" value="24 hours after acceptance; the commissioner can veto" />
      </Section>

      <Section id="playoffs" title="Playoffs">
        <Row label="Format" value={playoffFormat(guild.critics.length)} />
        <Row label="Globes round" value="Golden Globe nominations and wins, plus Oscar nominations" />
        <Row label="Awards Night" value="Oscar nominations and wins (wins count more, Best Picture most)" />
        <Row label="Who scores" value="Movies that started in their release month, plus your actors and directors. An acting or directing award also gives the movie's owner a share." />
        <Row label="Tie breaker" value="Higher seed" />
        <LeagueSwitch
          guildId={guildId}
          setting="razzie_enabled"
          label="The Razzie"
          description="The bottom two play a consolation final on Awards Night. The loser takes home the Razzie. Set when the guild forms; locked once the draft starts."
          initial={guild.razzie_enabled ?? true}
          canEdit={isOwner && !draftStarted}
        />
      </Section>

      {isOwner ? (
        <>
          {!draftStarted && <Section id="invite" title="Invite critics">
            <ShareInvite
              invite={{ code: guild.invite_code, guildName: guild.name, inviterName: ownerProfile?.display_name ?? null, season: guild.season_year, practice: !!guild.is_simulation }}
            />
          </Section>}
          {!draftStarted && <InviteSection guildId={guildId} initialInvitations={invitations} />}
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
