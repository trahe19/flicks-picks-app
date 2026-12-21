"use server";

import { createClient } from "@/lib/supabase/server";
import { getMessages, postMessage, type ChatMessage } from "@/services/chat.service";

async function uid() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function loadChatAction(guildId: string): Promise<{ messages: ChatMessage[]; error?: string }> {
  const u = await uid();
  if (!u) return { messages: [], error: "Please sign in." };
  try {
    return { messages: await getMessages(guildId, u) };
  } catch (e) {
    return { messages: [], error: e instanceof Error ? e.message : "Couldn't load the chat." };
  }
}

export async function sendChatAction(guildId: string, body: string): Promise<{ error?: string }> {
  const u = await uid();
  if (!u) return { error: "Please sign in." };
  try {
    await postMessage(guildId, u, body);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't send." };
  }
}
