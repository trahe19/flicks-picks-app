import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { getOpeningsToEnter } from "@/services/predictions.service";
import { saveOpeningAction } from "./actions";

export const metadata: Metadata = { title: "Admin — Opening weekends" };

export default async function AdminOpeningsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await getProfileById(user.id))?.is_admin) redirect("/dashboard");
  const list = await getOpeningsToEnter();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Opening weekends"
        description="Box Office Call scoring. Enter each movie's US Friday–Sunday opening (previews included), in millions, once the weekend actuals are out (usually Monday)."
      />
      <ul className="divide-y rounded-xl border text-sm">
        {list.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 p-2">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{m.title}</span>
              <span className="ml-2 text-xs text-muted-foreground">
                {m.release_date} · {m.calls} call{m.calls === 1 ? "" : "s"}
              </span>
            </span>
            <form action={saveOpeningAction} className="flex items-center gap-1.5">
              <input type="hidden" name="movie_id" value={m.id} />
              <span className="text-muted-foreground">$</span>
              <input
                name="actual_m"
                inputMode="decimal"
                defaultValue={m.actual ? String(Math.round(Number(m.actual) / 1e5) / 10) : ""}
                className="w-20 rounded border bg-transparent px-2 py-1"
              />
              <span className="text-muted-foreground">M</span>
              <Button size="sm" variant={m.actual ? "outline" : "default"} type="submit">
                {m.actual ? "Update" : "Save"}
              </Button>
            </form>
          </li>
        ))}
        {list.length === 0 && <li className="p-4 text-muted-foreground">No recent openings with calls.</li>}
      </ul>
    </div>
  );
}
