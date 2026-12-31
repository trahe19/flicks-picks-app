"use client";

/** What goes out when someone invites a friend to FlicksPicks. */
export const APP_INVITE_TEXT = "Join me on FlicksPicks: draft this year's movies with friends, rate what you watch, and see who called the hits.";

/**
 * Invite someone to FlicksPicks: the phone's share sheet (Messages, Instagram, WhatsApp…) where
 * there is one, otherwise the link copied. With your id, it's your personal link: friends who sign
 * up from it follow you and you follow them back. Returns "copied" when it fell back to copying.
 */
export async function shareApp(userId?: string | null): Promise<"shared" | "copied" | "cancelled"> {
  const url = `${window.location.origin}/${userId ? `?ref=${userId}` : ""}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: "FlicksPicks", text: APP_INVITE_TEXT, url });
      return "shared";
    } catch {
      return "cancelled";
    }
  }
  await navigator.clipboard.writeText(`${APP_INVITE_TEXT} ${url}`).catch(() => {});
  return "copied";
}

/**
 * Share any page (a post, a profile, a list): the phone's share sheet (Messages, Instagram,
 * WhatsApp…) where there is one, otherwise the link copied. The page's own preview image shows in
 * the text thread. Returns "copied" when it fell back to copying.
 */
export async function shareLink(path: string, text?: string): Promise<"shared" | "copied" | "cancelled"> {
  const url = `${window.location.origin}${path}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: "FlicksPicks", ...(text ? { text } : {}), url });
      return "shared";
    } catch {
      return "cancelled";
    }
  }
  await navigator.clipboard.writeText(url).catch(() => {});
  return "copied";
}
