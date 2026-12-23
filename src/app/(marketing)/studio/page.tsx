import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Studio } from "@/components/studio/Studio";

export const metadata: Metadata = { title: "Studio" };

export default async function StudioPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 pb-16 pt-8">
      <header className="space-y-1">
        <h1 className="text-4xl font-black tracking-tight">Studio</h1>
        <p className="text-muted-foreground">Cut moments from any movie, speed them up or slow them down, drop a beat under it and add your voice.</p>
      </header>
      <Studio signedIn={!!user} />
      <p className="text-[11px] text-muted-foreground">
        Clips come from official YouTube videos and play in YouTube&apos;s own player. Music streams from Audius (Open Music License) and Jamendo (Creative Commons), and the artist is credited on every post.
      </p>
    </main>
  );
}
