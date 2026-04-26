import type { GuildRow, GuildCriticRow, ScoringConfig } from "./database";

export type Guild = GuildRow;
export type GuildCritic = GuildCriticRow;
export type GuildRole = "owner" | "admin" | "critic";

export interface GuildWithCritics extends Guild {
  critics: GuildCriticRow[];
}

export interface GuildWithOwner extends Guild {
  owner: { id: string; display_name: string; avatar_url: string | null };
}

export interface CreateGuildInput {
  name: string;
  description?: string;
  season_year: number;
  draft_format: Guild["draft_format"];
  max_roster_size: number;
  scoring_config?: Partial<ScoringConfig>;
}

export interface UpdateGuildInput {
  name?: string;
  description?: string;
  draft_format?: Guild["draft_format"];
  max_roster_size?: number;
  scoring_config?: Partial<ScoringConfig>;
  is_active?: boolean;
}
