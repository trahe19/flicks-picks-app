import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSeenSuggestions } from "@/services/taste.service";
import { QuickLog } from "@/components/log/QuickLog";

export const metadata: Metadata = { title: "Log what you've seen" };
export const dynamic = "force-dynamic";

/** Fast logging of movies you've already watched: tap the ones you've seen, say how they felt. */
export default async function LogPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/log");
  const first = await getSeenSuggestions(user.id).catch(() => []);
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold">What have you seen?</h1>
        <p className="text-muted-foreground">
          Tap every movie you&apos;ve watched, then say how it felt. The more you log, the better your picks get, and the next batch learns from what you tapped.
        </p>
      </header>
      <QuickLog initial={first} />
    </main>
  );
}
