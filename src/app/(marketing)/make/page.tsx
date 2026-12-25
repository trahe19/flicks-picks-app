import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { TemplateEditor } from "@/components/templates/TemplateEditor";
import { templateDef, type TemplateKind } from "@/utils/templates";
import { WeeklyPrompt } from "@/components/templates/WeeklyPrompt";

export const metadata: Metadata = { title: "Make a tier list or top 10" };

type Props = { searchParams: Promise<{ t?: string; title?: string }> };

/** Templates: tier lists, top 10s, overrated vs underrated and more, posted to the Lobby. */
export default async function MakePage({ searchParams }: Props) {
  const { t, title } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 pb-24 pt-8">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold">Make a list</h1>
        <p className="text-sm text-muted-foreground">Tier lists, top 10s, hot takes. Pick a template, search movies in, post it.</p>
      </header>
      {!title && <WeeklyPrompt />}
      <TemplateEditor key={`${t}-${title}`} signedIn={!!user} initial={templateDef(t ?? "") ? (t as TemplateKind) : undefined} initialTitle={title?.slice(0, 80)} />
    </main>
  );
}
