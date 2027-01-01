/**
 * Direct messages: conversations between people, with movies, posts, articles, profiles and lists
 * sent into the chat as cards. SERVER-ONLY: reads and writes use the service role after the caller
 * is checked to be in the conversation.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/services/notifications.service";

export type DmAttachmentKind = "movie" | "post" | "article" | "profile" | "talent" | "list" | "link";

export interface DmAttachment {
  kind: DmAttachmentKind;
  /** A path on FlicksPicks ("/movies/…") or, for an outside article, a full https URL. */
  path: string;
  title: string;
  subtitle?: string | null;
  image?: string | null;
}

export interface DmMessage {
  id: string;
  user_id: string;
  body: string | null;
  attachment: DmAttachment | null;
  created_at: string;
}

export interface DmPerson {
  id: string;
  name: string;
  username: string | null;
  avatar_url: string | null;
}

export interface DmThreadSummary {
  id: string;
  others: DmPerson[];
  last: DmMessage | null;
  last_message_at: string;
  unread: boolean;
  /** Someone you don't follow started this: it waits in Requests until you reply. */
  request: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };

const PERSON = "id, display_name, username, avatar_url";
const toPerson = (p: { id: string; display_name: string | null; username: string | null; avatar_url: string | null }): DmPerson => ({
  id: p.id,
  name: p.display_name ?? p.username ?? "Critic",
  username: p.username,
  avatar_url: p.avatar_url,
});

async function assertMember(threadId: string, userId: string) {
  const { data } = await db().from("dm_members").select("user_id").eq("thread_id", threadId).eq("user_id", userId).maybeSingle();
  if (!data) throw new Error("That conversation isn't yours.");
}

async function blockedBetween(a: string, b: string): Promise<boolean> {
  const { data } = await db()
    .from("user_blocks")
    .select("blocker_id")
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`)
    .limit(1);
  return !!data?.length;
}

/** The one-on-one conversation between two people, started if it doesn't exist yet. */
export async function openThreadWith(userId: string, otherId: string): Promise<string> {
  if (userId === otherId) throw new Error("That's you.");
  const a = db();
  const { data: other } = await a.from("profiles").select("id, is_bot").eq("id", otherId).maybeSingle();
  if (!other || other.is_bot) throw new Error("Couldn't find that person.");
  if (await blockedBetween(userId, otherId)) throw new Error("You can't message this person.");

  // An existing one-on-one: both are members and nobody else is.
  const { data: mine } = await a.from("dm_members").select("thread_id").eq("user_id", userId);
  const ids = ((mine ?? []) as Array<{ thread_id: string }>).map((m) => m.thread_id);
  if (ids.length) {
    const { data: members } = await a.from("dm_members").select("thread_id, user_id").in("thread_id", ids);
    const byThread = new Map<string, string[]>();
    for (const m of (members ?? []) as Array<{ thread_id: string; user_id: string }>) byThread.set(m.thread_id, [...(byThread.get(m.thread_id) ?? []), m.user_id]);
    for (const [t, us] of byThread) if (us.length === 2 && us.includes(otherId)) return t;
  }

  // New: it lands in their Requests unless they follow you.
  const { data: follows } = await a.from("follows").select("follower_id").eq("follower_id", otherId).eq("followee_id", userId).maybeSingle();
  const { data: thread, error } = await a.from("dm_threads").insert({}).select("id").single();
  if (error || !thread) throw new Error(error?.message ?? "Couldn't start that conversation.");
  const { error: mErr } = await a.from("dm_members").insert([
    { thread_id: thread.id, user_id: userId, accepted: true },
    { thread_id: thread.id, user_id: otherId, accepted: !!follows, last_read_at: new Date(0).toISOString() },
  ]);
  if (mErr) throw new Error(mErr.message);
  return thread.id;
}

export async function listThreads(userId: string): Promise<DmThreadSummary[]> {
  const a = db();
  const { data: mine } = await a.from("dm_members").select("thread_id, last_read_at, accepted").eq("user_id", userId);
  const rows = (mine ?? []) as Array<{ thread_id: string; last_read_at: string; accepted: boolean }>;
  if (!rows.length) return [];
  const ids = rows.map((r) => r.thread_id);
  const [{ data: threads }, { data: members }] = await Promise.all([
    a.from("dm_threads").select("id, last_message_at").in("id", ids),
    a.from("dm_members").select(`thread_id, user_id, profiles(${PERSON})`).in("thread_id", ids).neq("user_id", userId),
  ]);
  const others = new Map<string, DmPerson[]>();
  for (const m of (members ?? []) as Array<{ thread_id: string; profiles: Parameters<typeof toPerson>[0] | null }>) {
    if (m.profiles) others.set(m.thread_id, [...(others.get(m.thread_id) ?? []), toPerson(m.profiles)]);
  }
  // The latest message in each conversation.
  const last = new Map<string, DmMessage>();
  await Promise.all(
    ids.map(async (id) => {
      const { data } = await a.from("dm_messages").select("id, user_id, body, attachment, created_at").eq("thread_id", id).order("created_at", { ascending: false }).limit(1);
      if (data?.[0]) last.set(id, data[0] as DmMessage);
    }),
  );
  const mineBy = new Map(rows.map((r) => [r.thread_id, r]));
  return ((threads ?? []) as Array<{ id: string; last_message_at: string }>)
    .filter((t) => last.has(t.id)) // a conversation shows up once something's been said
    .map((t) => {
      const l = last.get(t.id)!;
      const me = mineBy.get(t.id)!;
      return {
        id: t.id,
        others: others.get(t.id) ?? [],
        last: l,
        last_message_at: t.last_message_at,
        unread: l.user_id !== userId && new Date(l.created_at) > new Date(me.last_read_at),
        request: !me.accepted,
      };
    })
    .sort((x, y) => y.last_message_at.localeCompare(x.last_message_at));
}

export async function unreadCount(userId: string): Promise<number> {
  const threads = await listThreads(userId).catch(() => []);
  return threads.filter((t) => t.unread && !t.request).length;
}

export async function getThread(threadId: string, userId: string, limit = 100): Promise<{ others: DmPerson[]; messages: DmMessage[]; request: boolean }> {
  await assertMember(threadId, userId);
  const a = db();
  const [{ data: msgs }, { data: members }] = await Promise.all([
    a.from("dm_messages").select("id, user_id, body, attachment, created_at").eq("thread_id", threadId).order("created_at", { ascending: false }).limit(limit),
    a.from("dm_members").select(`user_id, accepted, profiles(${PERSON})`).eq("thread_id", threadId),
  ]);
  const ms = (members ?? []) as Array<{ user_id: string; accepted: boolean; profiles: Parameters<typeof toPerson>[0] | null }>;
  await a.from("dm_members").update({ last_read_at: new Date().toISOString() }).eq("thread_id", threadId).eq("user_id", userId);
  return {
    others: ms.filter((m) => m.user_id !== userId && m.profiles).map((m) => toPerson(m.profiles!)),
    messages: ((msgs ?? []) as DmMessage[]).reverse(),
    request: ms.some((m) => m.user_id === userId && !m.accepted),
  };
}

/** Only https links, or paths on this site. */
function cleanAttachment(x: DmAttachment | null | undefined): DmAttachment | null {
  if (!x) return null;
  const path = String(x.path ?? "");
  const internal = /^\/[a-z0-9\-/_?=&.%]*$/i.test(path) && !path.startsWith("//");
  const external = /^https:\/\/[^\s]+$/i.test(path);
  if (!internal && !external) return null;
  const image = x.image && /^https:\/\/[^\s]+$/i.test(x.image) ? x.image : null;
  const kinds: DmAttachmentKind[] = ["movie", "post", "article", "profile", "talent", "list", "link"];
  return {
    kind: kinds.includes(x.kind) ? x.kind : "link",
    path: path.slice(0, 500),
    title: String(x.title ?? "").slice(0, 200) || "Link",
    subtitle: x.subtitle ? String(x.subtitle).slice(0, 200) : null,
    image,
  };
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Fill in the real title and picture for things on FlicksPicks, so a card can't be mislabeled. */
async function enrich(att: DmAttachment | null): Promise<DmAttachment | null> {
  if (!att || !att.path.startsWith("/")) return att;
  const a = db();
  const m = (re: string) => att.path.match(new RegExp(`^${re}(?:[/?#]|$)`, "i"));
  try {
    let hit = m(`/movies/(${UUID})`);
    if (hit) {
      const { data } = await a.from("movies").select("title, poster_url, release_date").eq("id", hit[1]).maybeSingle();
      if (data) return { ...att, kind: "movie", title: data.title, image: data.poster_url, subtitle: data.release_date ? data.release_date.slice(0, 4) : null };
    }
    hit = m(`/r/(${UUID})`);
    if (hit) {
      const { data } = await a.from("ratings").select("review, score, profiles(display_name), movies(title, poster_url)").eq("id", hit[1]).maybeSingle();
      if (data) return { ...att, kind: "post", title: `${data.profiles?.display_name ?? "Someone"} on ${data.movies?.title ?? "a movie"}`, image: data.movies?.poster_url ?? null, subtitle: data.review ? String(data.review).slice(0, 120) : null };
    }
    hit = m(`/u/(${UUID})`);
    if (hit) {
      const { data } = await a.from("profiles").select("display_name, username, avatar_url").eq("id", hit[1]).maybeSingle();
      if (data) return { ...att, kind: "profile", title: data.display_name ?? data.username ?? "Critic", image: data.avatar_url, subtitle: data.username ? `@${data.username}` : null };
    }
    hit = m(`/talent/(${UUID})`);
    if (hit) {
      const { data } = await a.from("people").select("name, profile_url").eq("id", hit[1]).maybeSingle();
      if (data) return { ...att, kind: "talent", title: data.name, image: data.profile_url, subtitle: null };
    }
    if (m("/news/[^/]+")) return { ...att, kind: "article" };
    if (m("/lists/[^/]+")) return { ...att, kind: "list" };
  } catch {
    // keep what was sent
  }
  return att;
}

export async function sendMessage(threadId: string, userId: string, body: string | null, attachment?: DmAttachment | null): Promise<DmMessage> {
  await assertMember(threadId, userId);
  const a = db();
  const text = body?.trim().slice(0, 2000) || null;
  const att = await enrich(cleanAttachment(attachment));
  if (!text && !att) throw new Error("Write something first.");

  const { data: members } = await a.from("dm_members").select("user_id, accepted").eq("thread_id", threadId);
  const ms = (members ?? []) as Array<{ user_id: string; accepted: boolean }>;
  const others = ms.filter((m) => m.user_id !== userId).map((m) => m.user_id);
  for (const o of others) if (await blockedBetween(userId, o)) throw new Error("You can't message this person.");

  const now = new Date().toISOString();
  const { data: msg, error } = await a.from("dm_messages").insert({ thread_id: threadId, user_id: userId, body: text, attachment: att }).select("id, user_id, body, attachment, created_at").single();
  if (error || !msg) throw new Error(error?.message ?? "Couldn't send that.");
  await Promise.all([
    a.from("dm_threads").update({ last_message_at: now }).eq("id", threadId),
    // Replying accepts a request; your own message counts as read.
    a.from("dm_members").update({ last_read_at: now, accepted: true }).eq("thread_id", threadId).eq("user_id", userId),
  ]);

  // Tell the others (at most one alert per conversation every 10 minutes, and none for requests).
  const { data: p } = await a.from("profiles").select("display_name").eq("id", userId).maybeSingle();
  const name = p?.display_name ?? "Someone";
  const slot = Math.floor(Date.now() / (10 * 60 * 1000));
  const accepted = new Set(ms.filter((m) => m.accepted).map((m) => m.user_id));
  await notify(
    others.map((id) => ({
      userId: id,
      kind: "dm",
      title: accepted.has(id) ? `${name} sent you a message` : `${name} wants to send you a message`,
      body: text ? text.slice(0, 140) : att ? `Sent ${att.title}` : undefined,
      href: `/messages/${threadId}`,
      dedupeKey: `dm:${threadId}:${slot}`,
    })),
  ).catch(() => {});
  return msg as DmMessage;
}

/** Send one thing (a movie, a post…) to several people at once, each in your conversation with them. */
export async function shareTo(userId: string, recipientIds: string[], attachment: DmAttachment, note?: string | null): Promise<number> {
  let sent = 0;
  for (const rid of [...new Set(recipientIds)].slice(0, 20)) {
    const t = await openThreadWith(userId, rid);
    await sendMessage(t, userId, note ?? null, attachment);
    sent++;
  }
  return sent;
}

/** People to send to: who you follow and who follows you, most recently messaged first, optionally filtered by name. */
export async function suggestRecipients(userId: string, q = ""): Promise<DmPerson[]> {
  const a = db();
  const query = q.trim().replace(/[%,()]/g, "");
  if (query) {
    const { data } = await a
      .from("profiles")
      .select(PERSON)
      .or(`display_name.ilike.%${query}%,username.ilike.%${query}%`)
      .eq("is_bot", false)
      .neq("id", userId)
      .limit(12);
    return ((data ?? []) as Array<Parameters<typeof toPerson>[0]>).map(toPerson);
  }
  const [threads, { data: following }, { data: followers }] = await Promise.all([
    listThreads(userId).catch(() => [] as DmThreadSummary[]),
    a.from("follows").select(`profiles!follows_followee_id_fkey(${PERSON})`).eq("follower_id", userId).limit(200),
    a.from("follows").select(`profiles!follows_follower_id_fkey(${PERSON})`).eq("followee_id", userId).limit(200),
  ]);
  const out = new Map<string, DmPerson>();
  for (const t of threads) if (t.others.length === 1) out.set(t.others[0].id, t.others[0]);
  for (const r of [...((following ?? []) as Array<{ profiles: Parameters<typeof toPerson>[0] | null }>), ...((followers ?? []) as Array<{ profiles: Parameters<typeof toPerson>[0] | null }>)]) {
    if (r.profiles && r.profiles.id !== userId && !out.has(r.profiles.id)) out.set(r.profiles.id, toPerson(r.profiles));
  }
  return [...out.values()].slice(0, 30);
}

export async function blockUser(userId: string, otherId: string): Promise<void> {
  await db().from("user_blocks").upsert({ blocker_id: userId, blocked_id: otherId }, { onConflict: "blocker_id,blocked_id" });
}

/** Leave a conversation (it disappears from your inbox). */
export async function leaveThread(threadId: string, userId: string): Promise<void> {
  await db().from("dm_members").delete().eq("thread_id", threadId).eq("user_id", userId);
}
