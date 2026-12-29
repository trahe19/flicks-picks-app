"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { hideInFeed } from "@/services/feed-rank.service";
import { track } from "@/services/events.service";

/** "Less like this": hide a person or a kind of post from your Lobby. */
export async function lessLikeThisAction(kind: "author" | "game", target: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "Sign in first." };
    if (kind !== "author" && kind !== "game") return { error: "Unknown option." };
    await hideInFeed(user.id, kind, target);
    await track(user.id, "less_like_this", { props: { kind, target: kind === "game" ? target : "author" } });
    revalidatePath("/lobby");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save that." };
  }
}
