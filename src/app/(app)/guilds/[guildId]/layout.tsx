import { clockFor } from "@/utils/clock";
import { SimBar } from "@/components/guild/SimBar";
import Link from "next/link";
import { Settings } from "lucide-react";
import { GuildTabs, type GuildTab } from "@/components/guild/GuildTabs";
import { HideInDraftRoom } from "@/components/guild/HideInDraftRoom";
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
      : [{ href: "/draft", label: "Draft", icon: "draft" as const }]),
    { href: "/roster", label: "All Teams", icon: "league" },
    { href: "/chat", label: "Chat", icon: "chat" },
  ];

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-lg font-black text-primary-foreground">
          {guild.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <Link href={`/guilds/${guildId}`} className="block truncate text-2xl font-extrabold tracking-tight hover:text-primary">
            {guild.name}
          </Link>
          <span className="text-xs text-muted-foreground">Season {guild.season_year}</span>
        </div>
        <Link
          href={`/guilds/${guildId}/settings`}
          aria-label="Guild settings"
          className="flex size-9 items-center justify-center rounded-full border border-white/10 text-muted-foreground transition hover:border-white/25 hover:text-foreground"
        >
          <Settings className="size-4" />
        </Link>
        {guild.is_simulation && (
          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">Simulation</span>
        )}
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
      <GuildTabs guildId={guildId} tabs={tabs} />
      </HideInDraftRoom>
      {children}
    </>
  );
}
