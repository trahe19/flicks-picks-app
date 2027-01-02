import { clockFor } from "@/utils/clock";
import { SimBar } from "@/components/guild/SimBar";
import Link from "next/link";
import { Settings } from "lucide-react";
import { OnlyOnOverview } from "@/components/guild/OnlyOnOverview";
import { GuildTabs, type GuildTab } from "@/components/guild/GuildTabs";
import { HideInDraftRoom } from "@/components/guild/HideInDraftRoom";
import { GuildEmblem } from "@/components/brand/GuildEmblem";
import { createClient } from "@/lib/supabase/server";

// Simulation jumps load real box office, which can take a while.
export const maxDuration = 300;

export default async function GuildLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = await params;
  const supabase = await createClient();
  const [{ data: guild }, { data: drafts }] = await Promise.all([
    supabase.from("guilds").select("id, name, owner_id, season_year, is_simulation, sim_date").eq("id", guildId).maybeSingle(),
    supabase.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1),
  ]);
  const { data: auth } = await supabase.auth.getUser();
  if (!guild) return <>{children}</>;

  const drafted = drafts?.[0]?.status === "completed";
  const liveDraft = drafts?.[0]?.status === "active";
  const now = clockFor(guild.sim_date);
  const playoffSeason = now.getUTCFullYear() > guild.season_year || now.getUTCMonth() + 1 >= 12;

  // Only show what's useful right now: before the draft there's nothing to manage.
  const tabs: GuildTab[] = [
    { href: "", label: "Overview", icon: "overview" },
    ...(drafted
      ? [
          { href: "/lineup", label: "My Team", icon: "team" as const },
          { href: "/matchups", label: "Matchups", icon: "matchups" as const },
          ...(playoffSeason ? [{ href: "/playoffs", label: "Playoffs", icon: "playoffs" as const }] : []),
          { href: "/vault", label: "Vault", icon: "vault" as const },
        ]
      : [
          { href: "/draft", label: "Draft", icon: "draft" as const },
          // Always findable: before the draft it explains that claiming opens once the draft is done.
          { href: "/vault", label: "Vault", icon: "vault" as const },
        ]),
    { href: "/chat", label: "Chat", icon: "chat" },
  ];

  return (
    <>
      {/* Tabs first, so they sit in the same place on every guild page. */}
      <HideInDraftRoom live={liveDraft}>
      <GuildTabs guildId={guildId} tabs={tabs} />
      </HideInDraftRoom>
      <OnlyOnOverview guildId={guildId}>
      <div className="mb-4 flex items-center gap-3">
        <GuildEmblem emblem={(guild as { emblem?: string | null }).emblem ?? null} seed={guildId} className="size-12" />
        <div className="min-w-0 flex-1">
          <Link href={`/guilds/${guildId}`} className="block truncate text-2xl font-bold tracking-tight hover:text-primary">
            {guild.name}
          </Link>
          <span className="eyebrow text-muted-foreground">{guild.is_simulation ? `Replay · ${guild.season_year}` : `Season ${guild.season_year}`}</span>
        </div>
        <Link
          href={`/guilds/${guildId}/settings`}
          aria-label="Guild settings"
          className="flex size-9 items-center justify-center rounded-full border border-white/10 text-muted-foreground transition hover:border-white/25 hover:text-foreground"
        >
          <Settings className="size-4" />
        </Link>
      </div>
      <HideInDraftRoom live={liveDraft}>
      {guild.is_simulation && (
        <SimBar
          guildId={guildId}
          simDate={guild.sim_date ?? null}
          drafted={drafted}
          isOwner={auth.user?.id === guild.owner_id}
        />
      )}
      </HideInDraftRoom>
      </OnlyOnOverview>
      {children}
    </>
  );
}
