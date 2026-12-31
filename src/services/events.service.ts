/**
 * First-party product events (page views, key actions). SERVER-ONLY.
 * Never throws: if the table isn't there yet or the insert fails, the user's action
 * still goes through. No personal content goes in props (ids and short labels only).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK } from "@/lib/flags";

/** Event names we accept from the browser. Keep it short and meaningful. */
export const CLIENT_EVENTS = new Set([
  "page_view",
  "lobby_view",
  "lobby_sort",
  "less_like_this",
  "quick_log_seen",
  "quick_log_skip",
  "about_you_saved",
  "about_you_skipped",
  "share_invite",
  "client_error",
  "studio_device",
]);

export async function track(
  userId: string | null,
  name: string,
  opts: { path?: string | null; variant?: string | null; props?: Record<string, string | number | boolean | null> } = {},
): Promise<void> {
  if (USE_MOCK || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    await (createAdminClient() as unknown as SupabaseClient).from("events").insert({
      user_id: userId,
      name: name.slice(0, 64),
      path: opts.path?.slice(0, 200) ?? null,
      variant: opts.variant?.slice(0, 64) ?? null,
      props: opts.props ?? {},
    });
  } catch {
    // Analytics must never break the product.
  }
}
