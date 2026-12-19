import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK } from "@/lib/flags";
import type { FeedbackRow } from "@/types/database";

export type FeedbackKind = FeedbackRow["kind"];
const KINDS: FeedbackKind[] = ["question", "bug", "idea", "other"];

export interface FeedbackInput {
  userId: string | null;
  kind: string;
  message: string;
  email?: string | null;
  page?: string | null;
}

/**
 * Saves a Help-widget message. Uses the service-role client because signed-out
 * visitors can send feedback too; the table has RLS on with no policies, so
 * the browser can never read or write it directly.
 */
export async function submitFeedback(input: FeedbackInput): Promise<void> {
  const message = input.message.trim().slice(0, 2000);
  if (message.length < 3) throw new Error("Tell us a little more.");
  const kind = (KINDS.includes(input.kind as FeedbackKind) ? input.kind : "other") as FeedbackKind;
  const email = input.email?.trim() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email doesn't look right.");
  if (USE_MOCK) return;

  const { error } = await createAdminClient().from("feedback").insert({
    user_id: input.userId,
    kind,
    message,
    email,
    page: input.page?.slice(0, 200) ?? null,
  });
  if (error) throw new Error("Couldn't send that. Try again in a minute.");
}
