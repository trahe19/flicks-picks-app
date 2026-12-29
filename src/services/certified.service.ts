/**
 * Certified Critic: a badge for members who review seriously and have a full profile. Worked out
 * from what's already on the account (nothing stored), so it appears the moment you qualify and
 * goes away if you no longer do. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { CERTIFIED_RULES } from "@/utils/certified";
import { reviewFingerprint, reviewProblem } from "@/utils/review-quality";

export interface CertCheck {
  key: string;
  label: string;
  done: boolean;
  /** "12 of 20" style progress, when there's a count. */
  progress?: string;
  href: string;
}

export interface Certification {
  certified: boolean;
  checks: CertCheck[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };

export async function getCertification(userId: string): Promise<Certification> {
  const a = db();
  const R = CERTIFIED_RULES;
  const [{ data: p }, { data: reviews }, { count: rated }, { count: top }] = await Promise.all([
    a.from("profiles").select("avatar_url, bio, username, created_at, is_bot").eq("id", userId).maybeSingle(),
    a.from("ratings").select("review").eq("user_id", userId).not("review", "is", null).limit(2000),
    a.from("ratings").select("id", { count: "exact", head: true }).eq("user_id", userId),
    a.from("top_four").select("slot", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  if (!p || p.is_bot) return { certified: false, checks: [] };
  // Only solid reviews count (real writing, 100+ characters), and the same review pasted on several
  // movies counts once.
  const solid = new Set<string>();
  for (const r of (reviews ?? []) as Array<{ review: string | null }>) {
    if (!reviewProblem(r.review)) solid.add(reviewFingerprint(r.review!));
  }
  const written = solid.size;
  const days = p.created_at ? Math.floor((Date.now() - new Date(p.created_at).getTime()) / 86_400_000) : 0;
  const checks: CertCheck[] = [
    { key: "reviews", label: `Write ${R.reviews} real reviews (${R.reviewMinChars}+ characters each)`, done: written >= R.reviews, progress: `${Math.min(written, R.reviews)} of ${R.reviews}`, href: "/top" },
    { key: "ratings", label: `Rate ${R.ratings} movies or performances`, done: (rated ?? 0) >= R.ratings, progress: `${Math.min(rated ?? 0, R.ratings)} of ${R.ratings}`, href: "/top" },
    { key: "photo", label: "Add a profile photo", done: !!p.avatar_url, href: "/profile#edit-profile" },
    { key: "username", label: "Pick a username", done: !!p.username, href: "/profile#edit-profile" },
    { key: "bio", label: "Write a bio", done: (p.bio ?? "").trim().length >= R.bioMinChars, href: "/profile#edit-profile" },
    { key: "top4", label: "Pick your top 4 movies", done: (top ?? 0) >= 4, progress: `${Math.min(top ?? 0, 4)} of 4`, href: "/profile#top-movies" },
    { key: "age", label: `Be a member for ${R.memberDays} days`, done: days >= R.memberDays, progress: `${Math.min(days, R.memberDays)} of ${R.memberDays} days`, href: "/how-to-play" },
  ];
  return { certified: checks.every((c) => c.done), checks };
}
