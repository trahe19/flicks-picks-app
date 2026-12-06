import type { InvitationRow } from "./database";

export type Invitation = InvitationRow;
export type InvitationStatus = "pending" | "accepted" | "declined" | "expired";

export interface SendInvitationInput {
  guild_id: string;
  invited_email: string;
  invited_name?: string;
}
