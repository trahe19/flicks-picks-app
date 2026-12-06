import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { GuildCard } from "@/components/guild/GuildCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { JoinGuildDialog } from "@/components/guild/JoinGuildDialog";
import { getGuildsForCritic } from "@/services/guild.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";

export const metadata: Metadata = { title: "My Guilds" };

export default async function GuildsPage() {
  let userId = MOCK_USER_ID;
  if (!USE_MOCK) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  const guilds = await getGuildsForCritic(userId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Guilds"
        description="All guilds you belong to this season."
        actions={
          <div className="flex items-center gap-2">
            <JoinGuildDialog />
            <Button asChild size="sm" disabled={guilds.length >= 2}>
              <Link href="/guilds/new">
                <Users className="size-4 mr-1.5" />New Guild
              </Link>
            </Button>
          </div>
        }
      />

      {guilds.length === 0 ? (
        <EmptyState
          icon={Users}
          title="You haven't joined any guilds"
          description="Create your own or enter an invite code from a friend."
          action={
            <div className="flex items-center gap-2">
              <JoinGuildDialog />
              <Button asChild size="sm">
                <Link href="/guilds/new">Create Guild</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {guilds.map((guild) => (
            <GuildCard key={guild.id} guild={guild} />
          ))}
        </div>
      )}

      {guilds.length >= 2 && (
        <p className="mt-4 text-xs text-muted-foreground text-center">
          You&apos;ve reached the 2-guild limit on the free plan.
        </p>
      )}
    </div>
  );
}
