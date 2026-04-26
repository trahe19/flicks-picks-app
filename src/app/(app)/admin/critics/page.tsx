import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getAllProfiles, getProfileById } from "@/services/auth.service";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin — Critics" };

const MOCK_USER_ID = "mock-user-1";

export default async function AdminCriticsPage() {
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

  const critics = await getAllProfiles();

  return (
    <div>
      <PageHeader
        title="Admin — Critics"
        description={`${critics.length} registered critics`}
      />

      <div className="overflow-hidden rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/30">
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Critic</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Genre</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Guild Limit</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Role</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Joined</th>
            </tr>
          </thead>
          <tbody>
            {critics.map((critic) => {
              const initials = critic.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
              return (
                <tr key={critic.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar className="size-7">
                        <AvatarImage src={critic.avatar_url ?? undefined} />
                        <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{critic.display_name}</p>
                        {critic.bio && <p className="text-xs text-muted-foreground line-clamp-1">{critic.bio}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{critic.favorite_genre ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{critic.guild_limit}</td>
                  <td className="px-4 py-3">
                    <Badge variant={critic.is_admin ? "gold" : "secondary"}>
                      {critic.is_admin ? "Admin" : "Critic"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">
                    {new Date(critic.created_at).toLocaleDateString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
