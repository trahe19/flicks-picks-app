"use server";

import { createClient } from "@/lib/supabase/server";
import { CLIENT_EVENTS, track } from "@/services/events.service";

/** Log a whitelisted product event from the browser (signed-in or not). */
export async function trackAction(name: string, opts: { path?: string; variant?: string; props?: Record<string, string | number | boolean | null> } = {}): Promise<void> {
  if (!CLIENT_EVENTS.has(name)) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const props = Object.fromEntries(Object.entries(opts.props ?? {}).slice(0, 8).map(([k, v]) => [k.slice(0, 32), typeof v === "string" ? v.slice(0, 80) : v]));
  await track(user?.id ?? null, name, { path: opts.path, variant: opts.variant, props });
}
