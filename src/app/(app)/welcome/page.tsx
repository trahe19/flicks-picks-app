import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { findPeople } from "@/services/ratings.service";
import { WelcomeFlow } from "@/components/welcome/WelcomeFlow";

export const metadata = { title: "Welcome" };

/** The first minute after signing up: favorites, a few people, today's quiz. Every step skips. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: raw } = await searchParams;
  const next = raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\") && !raw.startsWith("/welcome") ? raw : "/dashboard";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const people = (await findPeople(user.id).catch(() => [])).filter((p) => !p.viewerFollows).slice(0, 8);
  return <WelcomeFlow next={next} people={people} />;
}
