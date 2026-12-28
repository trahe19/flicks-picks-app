/**
 * Personal invite links: someone who signs up from a member's link (?ref=<id>, kept in the fp_ref
 * cookie by the proxy) follows that member and is followed back, so day one starts with a friend
 * and that friend's friends as suggestions. SERVER-ONLY.
 */
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { setFollow } from "@/services/ratings.service";

export async function applyReferral(newUserId: string): Promise<void> {
  try {
    const jar = await cookies();
    const ref = jar.get("fp_ref")?.value;
    if (!ref || !/^[0-9a-f-]{36}$/.test(ref) || ref === newUserId) return;
    try {
      jar.delete("fp_ref");
    } catch {
      /* read-only here: it expires on its own */
    }
    const { data: inviter } = await createAdminClient().from("profiles").select("id").eq("id", ref).maybeSingle();
    if (!inviter) return;
    await setFollow(newUserId, ref, true);
    await setFollow(ref, newUserId, true);
  } catch (e) {
    console.error("referral follow failed:", e);
  }
}
