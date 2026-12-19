import { clockFor } from "@/utils/clock";
import { SimBar } from "@/components/guild/SimBar";
import Link from "next/link";
import { GuildTabs, type GuildTab } from "@/components/guild/GuildTabs";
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
  const now = clockFor(guild.sim_date);
  const playoffSeason = now.getUTCFullYear() > guild.season_year || now.getUTCMonth() + 1 >= 12;

  // Only show what's useful right now: before the draft there's nothing to manage.
  const tabs: GuildTab[] = [
    { href: "", label: "Home" },
    ...(drafted
      ? [
          { href: "/lineup", label: "My Team" },
          { href: "/matchups", label: "Matchups" },
          ...(playoffSeason ? [{ href: "/playoffs", label: "Playoffs" }] : []),
          { href: "/vault", label: "Vault" },
          { href: "/trades", label: "Trades" },
        ]
      : [{ href: "/draft", label: "Draft" }]),
    { href: "/roster", label: "League" },
    { href: "/settings", label: "Settings" },
  ];

  return (
    <>
      <div className="mb-3 flex items-baseline gap-3">
        <Link href={`/guilds/${guildId}`} className="text-2xl font-bold tracking-tight hover:text-primary">
          {guild.name}
        </Link>
        <span className="text-sm text-muted-foreground">Season {guild.season_year}</span>
        {guild.is_simulation && (
          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">Simulation</span>
        )}
      </div>
      {guild.is_simulation && (
        <SimBar
          guildId={guildId}
          simDate={guild.sim_date ?? null}
          drafted={drafted}
          isOwner={auth.user?.id === guild.owner_id}
        />
      )}
      <GuildTabs guildId={guildId} tabs={tabs} />
      {children}
    </>
  );
}
