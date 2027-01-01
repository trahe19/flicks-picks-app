"use server";

import { createClient } from "@/lib/supabase/server";
import {
  openThreadWith,
  listThreads,
  getThread,
  sendMessage,
  shareTo,
  suggestRecipients,
  blockUser,
  leaveThread,
  unreadCount,
  type DmAttachment,
  type DmMessage,
  type DmPerson,
  type DmThreadSummary,
} from "@/services/dm.service";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to send messages.");
  return user.id;
}

const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

export async function openThreadAction(otherId: string): Promise<{ threadId?: string; error?: string }> {
  try {
    return { threadId: await openThreadWith(await me(), otherId) };
  } catch (e) {
    return fail(e, "Couldn't open that conversation.");
  }
}

export async function threadsAction(): Promise<{ threads: DmThreadSummary[] }> {
  try {
    return { threads: await listThreads(await me()) };
  } catch {
    return { threads: [] };
  }
}

export async function threadAction(threadId: string): Promise<{ others?: DmPerson[]; messages?: DmMessage[]; request?: boolean; error?: string }> {
  try {
    return await getThread(threadId, await me());
  } catch (e) {
    return fail(e, "Couldn't load that conversation.");
  }
}

export async function sendDmAction(threadId: string, body: string | null, attachment?: DmAttachment | null): Promise<{ message?: DmMessage; error?: string }> {
  try {
    return { message: await sendMessage(threadId, await me(), body, attachment) };
  } catch (e) {
    return fail(e, "Couldn't send that.");
  }
}

export async function shareToAction(recipientIds: string[], attachment: DmAttachment, note?: string | null): Promise<{ sent?: number; error?: string }> {
  try {
    if (!recipientIds.length) throw new Error("Pick someone to send it to.");
    return { sent: await shareTo(await me(), recipientIds, attachment, note) };
  } catch (e) {
    return fail(e, "Couldn't send that.");
  }
}

export async function recipientsAction(q = ""): Promise<{ people: DmPerson[] }> {
  try {
    return { people: await suggestRecipients(await me(), q.slice(0, 40)) };
  } catch {
    return { people: [] };
  }
}

export async function blockAction(otherId: string): Promise<{ ok?: true; error?: string }> {
  try {
    await blockUser(await me(), otherId);
    return { ok: true };
  } catch (e) {
    return fail(e, "Couldn't block.");
  }
}

export async function leaveThreadAction(threadId: string): Promise<{ ok?: true; error?: string }> {
  try {
    await leaveThread(threadId, await me());
    return { ok: true };
  } catch (e) {
    return fail(e, "Couldn't remove that conversation.");
  }
}

export async function dmUnreadAction(): Promise<{ unread: number }> {
  try {
    return { unread: await unreadCount(await me()) };
  } catch {
    return { unread: 0 };
  }
}
