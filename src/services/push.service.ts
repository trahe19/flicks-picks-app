/**
 * Phone and desktop notifications (Web Push). Each device that turns them on stores a
 * subscription; notify() sends every new notification to the person's devices, unless they've
 * switched that kind off. Works on Android and desktop browsers, and on iPhone (iOS 16.4+) once
 * FlicksPicks is added to the Home Screen. Needs VAPID keys in the environment. SERVER-ONLY.
 */
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushCategory, type PushPrefs } from "@/utils/push";

// push_subscriptions / push_prefs aren't in the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };

let configured: boolean | null = null;
function ready(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:team@flickspicks.com", pub, priv);
  return (configured = true);
}
export const pushConfigured = () => ready();

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function saveSubscription(userId: string, sub: PushSub, userAgent: string | null): Promise<void> {
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error("That device can't take notifications.");
  const row = { user_id: userId, endpoint: sub.endpoint.slice(0, 1000), p256dh: sub.keys.p256dh.slice(0, 200), auth: sub.keys.auth.slice(0, 100), user_agent: userAgent?.slice(0, 300) ?? null };
  const { error } = await db().from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
  if (error) throw new Error(/relation|does not exist/i.test(error.message) ? "Phone notifications are almost ready." : error.message);
}

export async function removeSubscription(userId: string, endpoint: string): Promise<void> {
  await db().from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
}

export async function getPushPrefs(userId: string): Promise<PushPrefs> {
  const { data } = await db().from("profiles").select("push_prefs").eq("id", userId).maybeSingle();
  return (data?.push_prefs ?? {}) as PushPrefs;
}

export async function setPushPrefs(userId: string, prefs: PushPrefs): Promise<void> {
  const clean: PushPrefs = {};
  for (const k of ["social", "challenges", "guild", "movies"] as const) if (typeof prefs[k] === "boolean") clean[k] = prefs[k];
  const { error } = await db().from("profiles").update({ push_prefs: clean }).eq("id", userId);
  if (error) throw new Error(error.message);
}

export interface PushMessage {
  userId: string;
  kind: string;
  title: string;
  body?: string | null;
  href?: string | null;
}

/** Send notifications to people's devices (skips kinds they've turned off; drops dead devices). */
export async function sendPush(messages: PushMessage[]): Promise<void> {
  if (!messages.length || !ready()) return;
  const userIds = [...new Set(messages.map((m) => m.userId))];
  const [{ data: subs }, { data: profiles }] = await Promise.all([
    db().from("push_subscriptions").select("endpoint, p256dh, auth, user_id").in("user_id", userIds),
    db().from("profiles").select("id, push_prefs").in("id", userIds),
  ]);
  if (!subs?.length) return;
  const prefs = new Map<string, PushPrefs>(((profiles ?? []) as Array<{ id: string; push_prefs: PushPrefs | null }>).map((p) => [p.id, p.push_prefs ?? {}]));
  // Unread counts for the Home Screen badge.
  const unread = new Map<string, number>();
  await Promise.all(
    userIds.map(async (u) => {
      const { count } = await db().from("notifications").select("id", { count: "exact", head: true }).eq("user_id", u).is("read_at", null);
      unread.set(u, count ?? 0);
    }),
  );
  const dead: string[] = [];
  await Promise.all(
    messages.flatMap((m) => {
      if (prefs.get(m.userId)?.[pushCategory(m.kind)] === false) return [];
      const payload = JSON.stringify({ title: m.title, body: m.body ?? "", url: m.href ?? "/", tag: `${m.kind}:${m.href ?? ""}`, badge: unread.get(m.userId) ?? undefined });
      return ((subs ?? []) as Array<{ endpoint: string; p256dh: string; auth: string; user_id: string }>)
        .filter((s) => s.user_id === m.userId)
        .map((s) =>
          webpush
            .sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: "normal" })
            .catch((err: { statusCode?: number }) => {
              if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(s.endpoint);
            }),
        );
    }),
  );
  if (dead.length) await db().from("push_subscriptions").delete().in("endpoint", dead);
}
