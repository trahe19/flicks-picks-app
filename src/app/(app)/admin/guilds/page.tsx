import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAllGuilds } from "@/services/guild.service";
import { getProfileById } from "@/services/auth.service";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin — Guilds" };

const MOCK_USER_ID = "mock-user-1";

export default async function AdminGuildsPage() {
  const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

  let userId = MOCK_USER_ID;
  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    userId = user.id;
  }

  const profile = await getProfileById(userId);
  if (!profile?.is_admin && !isMock) redirect("/dashboard");

  const guilds = await getAllGuilds();

  return (
    <div>
      <PageHeader title="Admin — Guilds" description="All guilds on the platform." />

      <div className="overflow-hidden rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/30">
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Name</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Season</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Format</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Invite Code</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground"></th>
            </tr>
          </thead>
          <tbody>
            {guilds.map((guild) => (
              <tr key={guild.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3 font-medium">{guild.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{guild.season_year}</td>
                <td className="px-4 py-3 capitalize text-muted-foreground">{guild.draft_format}</td>
                <td className="px-4 py-3">
                  <Badge variant={guild.is_active ? "gold" : "secondary"}>
                    {guild.is_active ? "Active" : "Inactive"}
                  </Badge>
                </td>
                <td className="px-4 py-3 font-mono text-xs">{guild.invite_code}</td>
                <td className="px-4 py-3">
                  <Button asChild variant="ghost" size="xs">
                    <Link href={`/guilds/${guild.id}`}>View</Link>
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
