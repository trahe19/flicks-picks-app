import type { ProfileRow, GuildCriticRow } from "./database";

export type Profile = ProfileRow;
export type Critic = ProfileRow;

export interface CriticWithGuilds extends Profile {
  guild_critics: Array<
    GuildCriticRow & { guild: { id: string; name: string } }
  >;
}

export interface UpdateProfileInput {
  display_name?: string;
  bio?: string;
  favorite_genre?: string;
  avatar_url?: string;
}
