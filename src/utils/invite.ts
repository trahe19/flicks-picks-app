/** The ready-to-send invite message for a guild (shared by the share sheet, text and email). */
export interface InviteInfo {
  code: string;
  guildName: string;
  inviterName: string | null;
  season: number;
  practice?: boolean;
}

export function inviteLink(origin: string, code: string): string {
  return `${origin}/join?code=${encodeURIComponent(code)}`;
}

export function inviteMessage(i: InviteInfo, link: string): string {
  const who = i.inviterName ? `${i.inviterName.split(" ")[0]} invited you` : "You're invited";
  const what = i.practice
    ? `It's a practice guild replaying the ${i.season} movie season: we draft together, then fast-forward month by month and see how our picks would have scored.`
    : `It's fantasy football for movies: we each draft ${i.season}'s releases, set a lineup every month, and win matchups on box office, reviews and buzz. Free to play.`;
  return `🎬 ${who} to join "${i.guildName}" on FlicksPicks!\n\n${what}\n\nJoin here: ${link}\n(or enter code ${i.code} on FlicksPicks)`;
}

export function inviteSubject(i: InviteInfo): string {
  return `Join "${i.guildName}" on FlicksPicks`;
}
