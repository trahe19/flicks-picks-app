/**
 * Accounts: email/username + password sign-up and sign-in (alongside Google), and full account
 * deletion. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any; auth: ReturnType<typeof createAdminClient>["auth"] };

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/** The email behind a username (for signing in with a username), or null. */
export async function emailForUsername(username: string): Promise<string | null> {
  const name = username.trim().toLowerCase();
  if (!USERNAME_RE.test(name)) return null;
  const admin = db();
  const { data } = await admin.from("profiles").select("id").eq("username", name).maybeSingle();
  if (!data) return null;
  const { data: u } = await admin.auth.admin.getUserById(data.id);
  return u.user?.email ?? null;
}

export async function usernameTaken(username: string): Promise<boolean> {
  const { data } = await db().from("profiles").select("id").eq("username", username.trim().toLowerCase()).maybeSingle();
  return !!data;
}

export async function setUsername(userId: string, username: string): Promise<void> {
  const name = username.trim().toLowerCase();
  if (!USERNAME_RE.test(name)) throw new Error("Usernames are 3–20 letters, numbers or underscores.");
  const { data: before } = await db().from("profiles").select("username, display_name").eq("id", userId).maybeSingle();
  const { error } = await db().from("profiles").update({ username: name }).eq("id", userId);
  if (error) throw new Error(error.code === "23505" ? "That username is taken." : error.message);
  // No name set (it was standing in as the old username): keep it in step with the new one.
  const b = before as { username?: string | null; display_name?: string } | null;
  if (b?.display_name && b.username && b.display_name === b.username) await db().from("profiles").update({ display_name: name }).eq("id", userId);
}

/**
 * Delete an account for real. Guild history that other people rely on is handled first: guilds you
 * own pass to the next member (or are removed if you were the only one), and your picks, matchups and
 * invites go. Then the login itself is deleted, which removes your profile, ratings, posts and the rest.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const admin = db();
  const { data: owned } = await admin.from("guilds").select("id").eq("owner_id", userId);
  for (const g of (owned ?? []) as Array<{ id: string }>) {
    const { data: members } = await admin
      .from("guild_critics")
      .select("critic_id, joined_at, profiles!inner(is_bot)")
      .eq("guild_id", g.id)
      .neq("critic_id", userId)
      .eq("profiles.is_bot", false)
      .order("joined_at");
    const heir = (members ?? [])[0]?.critic_id as string | undefined;
    if (heir) {
      await admin.from("guilds").update({ owner_id: heir }).eq("id", g.id);
      await admin.from("guild_critics").update({ role: "owner" }).eq("guild_id", g.id).eq("critic_id", heir);
    } else {
      const { error } = await admin.from("guilds").delete().eq("id", g.id);
      if (error) throw new Error(`Couldn't remove your guild: ${error.message}`);
    }
  }
  await admin.from("invitations").delete().eq("invited_by", userId);
  await admin.from("matchups").update({ winner_id: null }).eq("winner_id", userId);
  await admin.from("matchup_scores").delete().eq("critic_id", userId);
  await admin.from("matchups").delete().or(`critic_a_id.eq.${userId},critic_b_id.eq.${userId}`);
  await admin.from("draft_picks").delete().eq("critic_id", userId);
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error(`Couldn't delete the account: ${error.message}`);
}
