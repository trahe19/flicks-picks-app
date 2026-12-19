"use server";

import { createClient } from "@/lib/supabase/server";
import { USE_MOCK } from "@/lib/flags";
import { submitFeedback } from "@/services/feedback.service";

export async function sendFeedbackAction(input: {
  kind: string;
  message: string;
  email?: string;
  page?: string;
}): Promise<{ ok?: true; error?: string }> {
  try {
    let userId: string | null = null;
    if (!USE_MOCK) {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      userId = user?.id ?? null;
    }
    await submitFeedback({ userId, ...input });
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't send that." };
  }
}
