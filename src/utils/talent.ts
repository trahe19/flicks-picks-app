/**
 * Talent rules — pure helpers shared by server and UI.
 *
 *  • Actors score only on movies where they're top-2 billed: #1 billed earns 50% of
 *    the movie's points, #2 billed earns 30%. Directors earn 50%.
 *  • A talent pick is identified in the draft UI by "actor:<personId>" or "director:<personId>".
 */
export type TalentRole = "actor" | "director";

export const ACTOR_SHARE_BY_BILLING = [0.5, 0.3]; // index = billing order
export const DIRECTOR_SHARE = 0.5;
export const SCORING_BILLING_MAX = ACTOR_SHARE_BY_BILLING.length - 1; // 0..1

export const DEFAULT_TALENT = { enabled: true, actorSlots: 1, directorSlots: 1, actorPicks: 3, directorPicks: 3 };

export function talentShare(role: TalentRole, billing: number): number {
  if (role === "director") return DIRECTOR_SHARE;
  return ACTOR_SHARE_BY_BILLING[billing] ?? 0;
}

export function talentKey(role: TalentRole, personId: string): string {
  return `${role}:${personId}`;
}

export function parseTalentKey(id: string): { role: TalentRole; personId: string } | null {
  const m = /^(actor|director):([0-9a-f-]{36})$/.exec(id);
  return m ? { role: m[1] as TalentRole, personId: m[2] } : null;
}

export function isTalentId(id: string): boolean {
  return parseTalentKey(id) !== null;
}

/** Talent rounds a guild drafts (0 when talent is off). */
export function talentRounds(g: { talent_enabled?: boolean | null; actor_picks?: number | null; director_picks?: number | null }): number {
  if (g.talent_enabled === false) return 0;
  return (g.actor_picks ?? DEFAULT_TALENT.actorPicks) + (g.director_picks ?? DEFAULT_TALENT.directorPicks);
}

export function roleLabel(role: TalentRole, billing?: number): string {
  if (role === "director") return "Director";
  return billing === 0 ? "Lead" : billing === 1 ? "Co-lead" : "Supporting";
}
