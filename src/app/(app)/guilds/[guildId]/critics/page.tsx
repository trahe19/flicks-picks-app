import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { InviteSection } from "@/components/guild/InviteSection";
import { getGuildWithCritics } from "@/services/guild.service";
import { getInvitationsForGuild } from "@/services/invitation.service";
import { getProfilesByIds } from "@/services/auth.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";

interface Props {
  params: Promise<{ guildId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  return { title: guild ? `Critics — ${guild.name}` : "Critics" };
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default async function GuildCriticsPage({ params }: Props) {
  const { guildId } = await params;

  // Resolve current user
  let currentUserId: string | null = null;
  if (USE_MOCK) {
    currentUserId = MOCK_USER_ID;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    currentUserId = user.id;
  }

  const [guild, allInvitations] = await Promise.all([
    getGuildWithCritics(guildId),
    getInvitationsForGuild(guildId),
  ]);

  if (!guild) notFound();

  const criticProfiles = await getProfilesByIds(guild.critics.map((c) => c.critic_id));
  const profileMap = Object.fromEntries(criticProfiles.map((p) => [p.id, p]));

  const currentMembership = guild.critics.find((c) => c.critic_id === currentUserId);
  const isOwnerOrAdmin =
    currentMembership?.role === "owner" || currentMembership?.role === "admin";

  const memberCount = guild.critics.length;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Critics"
        description={`${guild.name} · ${memberCount} member${memberCount === 1 ? "" : "s"}`}
      />

      {/* ── Two-column layout on large screens: roster left, invite right ── */}
      <div className="grid lg:grid-cols-[1fr_320px] gap-8 items-start">

        {/* ── Guild members ───────────────────────────────────────────────── */}
        <section>
          <SectionLabel>Guild Members</SectionLabel>
          <div className="grid sm:grid-cols-2 gap-3">
            {guild.critics.map((membership) => {
              const profile = profileMap[membership.critic_id];
              const name = profile?.display_name ?? "Unknown Critic";

              return (
                <div
                  key={membership.critic_id}
                  className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted/20"
                >
                  <Avatar className="size-9 shrink-0">
                    <AvatarImage src={profile?.avatar_url ?? undefined} />
                    <AvatarFallback className="text-sm font-medium">
                      {initials(name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{name}</p>
                    {profile?.favorite_genre && (
                      <p className="text-xs text-muted-foreground truncate">
                        {profile.favorite_genre}
                      </p>
                    )}
                  </div>

                  <Badge
                    variant={
                      membership.role === "owner"
                        ? "gold"
                        : membership.role === "admin"
                        ? "secondary"
                        : "outline"
                    }
                    className="text-xs capitalize shrink-0"
                  >
                    {membership.role}
                  </Badge>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Invite panel (owner/admin only) ─────────────────────────────── */}
        {isOwnerOrAdmin && (
          <aside>
            <InviteSection guildId={guildId} initialInvitations={allInvitations} />
          </aside>
        )}
      </div>
    </div>
  );
}
