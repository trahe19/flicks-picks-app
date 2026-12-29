import { redirect } from "next/navigation";
import { GuildTabs } from "@/components/guild/GuildTabs";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";

/** Admin area: admins only, one set of tabs for every admin tool. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await getProfileById(user.id))?.is_admin) redirect("/dashboard");
  return (
    <>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Admin</p>
      <GuildTabs
        basePath="/admin"
        tabs={[
          { href: "/insights", label: "Insights" },
          { href: "/movies", label: "Movies and scores" },
          { href: "/awards", label: "Awards" },
          { href: "/openings", label: "Openings" },
          { href: "/guilds", label: "Guilds" },
          { href: "/critics", label: "Critics" },
          { href: "/simulate", label: "Simulator" },
        ]}
      />
      {children}
    </>
  );
}
