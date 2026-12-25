"use server";

import { createClient } from "@/lib/supabase/server";
import { getNudges, type Nudge } from "@/services/nudges.service";

/** What this member could do next (empty when signed out). `today` is their local date. */
export async function nudgesAction(today: string): Promise<Nudge[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return [];
  return getNudges(user.id, today).catch(() => []);
}
