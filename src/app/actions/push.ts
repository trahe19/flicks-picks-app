"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getPushPrefs, removeSubscription, saveSubscription, setPushPrefs, type PushSub } from "@/services/push.service";
import type { PushPrefs } from "@/utils/push";
import { notify } from "@/services/notifications.service";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}
const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

export async function subscribePushAction(sub: PushSub): Promise<{ error?: string }> {
  try {
    const userId = await me();
    await saveSubscription(userId, sub, (await headers()).get("user-agent"));
    // A first notification so they can see it works.
    // (In the bell too: anything that shows on your phone is also in the app.)
    await notify([{ userId, kind: "welcome", title: "Notifications are on", body: "You'll hear about likes, comments, follows, challenges and your guilds here.", href: "/dashboard", dedupeKey: "welcome" }]);
    return {};
  } catch (e) {
    return fail(e, "Couldn't turn on notifications.");
  }
}

export async function unsubscribePushAction(endpoint: string): Promise<{ error?: string }> {
  try {
    await removeSubscription(await me(), endpoint);
    return {};
  } catch (e) {
    return fail(e, "Couldn't turn off notifications.");
  }
}

export async function pushPrefsAction(): Promise<PushPrefs> {
  try {
    return await getPushPrefs(await me());
  } catch {
    return {};
  }
}

export async function setPushPrefsAction(prefs: PushPrefs): Promise<{ error?: string }> {
  try {
    await setPushPrefs(await me(), prefs);
    return {};
  } catch (e) {
    return fail(e, "Couldn't save that.");
  }
}
