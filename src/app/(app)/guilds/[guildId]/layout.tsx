import Link from "next/link";
import { GuildTabs, type GuildTab } from "@/components/guild/GuildTabs";
import { createClient } from "@/lib/supabase/server";

export default async function GuildLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = await params;
  const supabase = await createClient();
  const [{ data: { user } }, { data: guild }, { data: drafts }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("guilds").select("id, name, owner_id, season_year").eq("id", guildId).maybeSingle(),
    supabase.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1),
  ]);
  if (!guild) return <>{children}</>;

  const drafted = drafts?.[0]?.status === "completed";
  const isOwner = !!user && guild.owner_id === user.id;
  const now = new Date();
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
    ...(isOwner ? [{ href: "/settings", label: "Settings" }] : []),
  ];

  return (
    <>
      <div className="mb-3 flex items-baseline gap-3">
        <Link href={`/guilds/${guildId}`} className="text-2xl font-bold tracking-tight hover:text-primary">
          {guild.name}
        </Link>
        <span className="text-sm text-muted-foreground">Season {guild.season_year}</span>
      </div>
      <GuildTabs guildId={guildId} tabs={tabs} />
      {children}
    </>
  );
}
