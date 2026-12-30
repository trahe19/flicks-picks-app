"use server";

import { createClient } from "@/lib/supabase/server";
import { saveAboutYou, type AboutYou } from "@/services/audience.service";
import { track } from "@/services/events.service";

/** Welcome step answers. Never blocks onboarding: if saving fails, the flow continues. */
export async function aboutYouAction(input: AboutYou): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const answered = Object.values(input).filter((v) => (Array.isArray(v) ? v.length : !!v)).length;
  try {
    await saveAboutYou(user.id, input);
    await track(user.id, "about_you_saved", { props: { answered } });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
