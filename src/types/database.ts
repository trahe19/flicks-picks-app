// Auto-generated shape — replace with `supabase gen types typescript` once schema is stable.
// This gives TypeScript type safety for all Supabase queries in the meantime.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Omit<ProfileRow, "created_at" | "updated_at"> & { updated_at?: string };
        Update: Partial<Omit<ProfileRow, "id" | "created_at">>;
        Relationships: [];
      };
      guilds: {
        Row: GuildRow;
        Insert: Omit<GuildRow, "id" | "created_at" | "updated_at">;
        Update: Partial<Omit<GuildRow, "id" | "created_at">>;
        Relationships: [];
      };
      guild_critics: {
        Row: GuildCriticRow;
        Insert: Omit<GuildCriticRow, "joined_at">;
        Update: Partial<Pick<GuildCriticRow, "role" | "team_name">>;
        Relationships: [];
      };
      drafts: {
        Row: DraftRow;
        Insert: Omit<DraftRow, "id" | "created_at">;
        Update: Partial<Omit<DraftRow, "id" | "guild_id" | "created_at">>;
        Relationships: [];
      };
      draft_picks: {
        Row: DraftPickRow;
        Insert: Omit<DraftPickRow, "id" | "picked_at">;
        Update: Record<string, never>;
        Relationships: [];
      };
      rosters: {
        Row: RosterRow;
        Insert: Omit<RosterRow, "id" | "created_at">;
        Update: Partial<Omit<RosterRow, "id" | "created_at">>;
        Relationships: [];
      };
      roster_movies: {
        Row: RosterMovieRow;
        Insert: Omit<RosterMovieRow, "added_at"> & { added_at?: string };
        Update: Partial<Pick<RosterMovieRow, "is_starter" | "roster_id" | "banked_at" | "post_production">>;
        Relationships: [];
      };
      movies: {
        Row: MovieRow;
        Insert: Omit<MovieRow, "id" | "created_at" | "updated_at" | "popularity"> & { popularity?: number };
        Update: Partial<Omit<MovieRow, "id" | "created_at">>;
        Relationships: [];
      };
      movie_window_stats: {
        Row: MovieWindowStatsRow;
        Insert: Omit<MovieWindowStatsRow, "captured_at"> & { captured_at?: string };
        Update: Partial<MovieWindowStatsRow>;
        Relationships: [];
      };
      movie_awards: {
        Row: MovieAwardsRow;
        Insert: Partial<Omit<MovieAwardsRow, "movie_id">> & { movie_id: string };
        Update: Partial<MovieAwardsRow>;
        Relationships: [];
      };
      people: {
        Row: PersonRow;
        Insert: Omit<PersonRow, "id" | "updated_at"> & { updated_at?: string };
        Update: Partial<PersonRow>;
        Relationships: [];
      };
      movie_credits: {
        Row: MovieCreditRow;
        Insert: MovieCreditRow;
        Update: Partial<MovieCreditRow>;
        Relationships: [];
      };
      roster_people: {
        Row: RosterPersonRow;
        Insert: Omit<RosterPersonRow, "added_at" | "acquired_via"> & { acquired_via?: string; added_at?: string };
        Update: Partial<RosterPersonRow>;
        Relationships: [];
      };
      ratings: {
        Row: RatingRow;
        Insert: Omit<RatingRow, "id" | "created_at" | "updated_at" | "watched_earlier"> & { updated_at?: string; watched_earlier?: boolean };
        Update: Partial<RatingRow>;
        Relationships: [];
      };
      rating_reactions: {
        Row: RatingReactionRow;
        Insert: Omit<RatingReactionRow, "created_at">;
        Update: Partial<RatingReactionRow>;
        Relationships: [];
      };
      rating_comments: {
        Row: RatingCommentRow;
        Insert: Omit<RatingCommentRow, "id" | "created_at">;
        Update: Partial<RatingCommentRow>;
        Relationships: [];
      };
      arcade_results: {
        Row: ArcadeResultRow;
        Insert: Omit<ArcadeResultRow, "id" | "created_at" | "max_score" | "accuracy" | "picks"> & { max_score?: number | null; accuracy?: number | null; picks?: Json | null };
        Update: Partial<ArcadeResultRow>;
        Relationships: [];
      };
      feedback: {
        Row: FeedbackRow;
        Insert: Omit<FeedbackRow, "id" | "created_at">;
        Update: Partial<FeedbackRow>;
        Relationships: [];
      };
      challenge_pool: {
        Row: ChallengePoolRow;
        Insert: Omit<ChallengePoolRow, "created_at" | "points"> & { points?: number };
        Update: Partial<ChallengePoolRow>;
        Relationships: [];
      };
      challenge_entries: {
        Row: ChallengeEntryRow;
        Insert: Omit<ChallengeEntryRow, "id" | "created_at" | "updated_at" | "points" | "rank"> & { updated_at?: string; points?: number; rank?: number | null };
        Update: Partial<ChallengeEntryRow>;
        Relationships: [];
      };
      user_lists: {
        Row: UserListRow;
        Insert: Omit<UserListRow, "id" | "created_at" | "updated_at"> & { id?: string; updated_at?: string };
        Update: Partial<UserListRow>;
        Relationships: [];
      };
      user_list_items: {
        Row: UserListItemRow;
        Insert: Omit<UserListItemRow, "added_at"> & { added_at?: string };
        Update: Partial<UserListItemRow>;
        Relationships: [];
      };
      oscar_ballots: {
        Row: OscarBallotRow;
        Insert: Omit<OscarBallotRow, "updated_at"> & { updated_at?: string };
        Update: Partial<OscarBallotRow>;
        Relationships: [];
      };
      guild_messages: {
        Row: GuildMessageRow;
        Insert: Omit<GuildMessageRow, "id" | "created_at">;
        Update: Partial<GuildMessageRow>;
        Relationships: [];
      };
      opening_weekends: {
        Row: { movie_id: string; actual_usd: number; entered_at: string };
        Insert: { movie_id: string; actual_usd: number; entered_at?: string };
        Update: Partial<{ movie_id: string; actual_usd: number; entered_at: string }>;
        Relationships: [];
      };
      box_office_predictions: {
        Row: { id: string; user_id: string; movie_id: string; predicted_usd: number; created_at: string; updated_at: string };
        Insert: { user_id: string; movie_id: string; predicted_usd: number; updated_at?: string };
        Update: Partial<{ predicted_usd: number; updated_at: string }>;
        Relationships: [];
      };
      award_results: {
        Row: AwardResultRow;
        Insert: Omit<AwardResultRow, "id" | "created_at">;
        Update: Partial<AwardResultRow>;
        Relationships: [];
      };
      watchlist: {
        Row: { user_id: string; movie_id: string; created_at: string };
        Insert: { user_id: string; movie_id: string };
        Update: Partial<{ user_id: string; movie_id: string }>;
        Relationships: [];
      };
      watched: {
        Row: { user_id: string; movie_id: string; created_at: string };
        Insert: { user_id: string; movie_id: string };
        Update: Partial<{ user_id: string; movie_id: string }>;
        Relationships: [];
      };
      top_four: {
        Row: { user_id: string; slot: number; movie_id: string };
        Insert: { user_id: string; slot: number; movie_id: string };
        Update: Partial<{ user_id: string; slot: number; movie_id: string }>;
        Relationships: [];
      };
      notifications: {
        Row: NotificationRow;
        Insert: Omit<NotificationRow, "id" | "created_at" | "read_at"> & { read_at?: string | null };
        Update: Partial<NotificationRow>;
        Relationships: [];
      };
      follows: {
        Row: FollowRow;
        Insert: Omit<FollowRow, "created_at">;
        Update: Partial<FollowRow>;
        Relationships: [];
      };
      talent_starts: {
        Row: TalentStartRow;
        Insert: TalentStartRow;
        Update: Partial<TalentStartRow>;
        Relationships: [];
      };
      guild_activity: {
        Row: GuildActivityRow;
        Insert: Omit<GuildActivityRow, "id" | "created_at">;
        Update: Partial<GuildActivityRow>;
        Relationships: [];
      };
      vault_bids: {
        Row: VaultBidRow;
        Insert: Omit<VaultBidRow, "id" | "created_at" | "processed_at" | "status"> & { status?: VaultBidRow["status"] };
        Update: Partial<VaultBidRow>;
        Relationships: [];
      };
      playoff_matchups: {
        Row: PlayoffMatchupRow;
        Insert: Omit<PlayoffMatchupRow, "id" | "created_at" | "score_a" | "score_b" | "winner_id" | "is_final"> &
          Partial<Pick<PlayoffMatchupRow, "score_a" | "score_b" | "winner_id" | "is_final">>;
        Update: Partial<PlayoffMatchupRow>;
        Relationships: [];
      };
      trades: {
        Row: TradeRow;
        Insert: Omit<TradeRow, "id" | "created_at" | "accepted_at" | "resolved_at" | "fail_reason" | "status" | "note"> & {
          status?: TradeRow["status"];
          note?: string | null;
        };
        Update: Partial<TradeRow>;
        Relationships: [];
      };
      trade_items: {
        Row: TradeItemRow;
        Insert: Omit<TradeItemRow, "id" | "drop_on_accept"> & { id?: string; drop_on_accept?: boolean };
        Update: Partial<TradeItemRow>;
        Relationships: [];
      };
      movie_stats_snapshots: {
        Row: MovieStatsSnapshotRow;
        Insert: Omit<MovieStatsSnapshotRow, "captured_at"> & { captured_at?: string };
        Update: Partial<Omit<MovieStatsSnapshotRow, "movie_id" | "period_start">>;
        Relationships: [];
      };
      movie_stats: {
        Row: MovieStatsRow;
        Insert: Omit<MovieStatsRow, "updated_at"> & { updated_at?: string };
        Update: Partial<Omit<MovieStatsRow, "movie_id">>;
        Relationships: [];
      };
      matchups: {
        Row: MatchupRow;
        Insert: Omit<MatchupRow, "id" | "created_at">;
        Update: Partial<Omit<MatchupRow, "id" | "created_at">>;
        Relationships: [];
      };
      matchup_scores: {
        Row: MatchupScoreRow;
        Insert: Omit<MatchupScoreRow, "calculated_at"> & { calculated_at?: string };
        Update: Partial<Omit<MatchupScoreRow, "matchup_id" | "critic_id">>;
        Relationships: [];
      };
      invitations: {
        Row: InvitationRow;
        Insert: Omit<InvitationRow, "id" | "created_at">;
        Update: Partial<Pick<InvitationRow, "status">>;
        Relationships: [];
      };
    };
    Views: {
      movie_rating_stats: { Row: { movie_id: string; avg_score: number; ratings: number }; Relationships: [] };
      person_rating_stats: { Row: { person_id: string; role: "actor" | "director"; avg_score: number; ratings: number }; Relationships: [] };
      performance_rating_stats: {
        Row: { movie_id: string; person_id: string; role: "actor" | "director"; avg_score: number; ratings: number };
        Relationships: [];
      };
    };
    Functions: {
      join_guild_by_code: { Args: { p_code: string }; Returns: string };
    };
    Enums: {
      guild_critic_role: "owner" | "admin" | "critic";
      draft_status: "pending" | "active" | "completed" | "cancelled";
      draft_format: "snake" | "auction" | "linear" | "custom";
      invitation_status: "pending" | "accepted" | "declined" | "expired";
      draftable_type: "movie" | "actor" | "director";
    };
  };
}

// ── Row shapes — using `type` (not `interface`) so they satisfy Record<string, unknown> ──

export type ProfileRow = {
  id: string;               // references auth.users.id
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  favorite_genre: string | null;
  guild_limit: number;      // default 2 (free tier)
  is_admin: boolean;
  is_bot: boolean;          // practice bot (no login, auto-drafts)
  is_public?: boolean;      // public profile (default) or private
  is_premium?: boolean;     // Premium plan
  is_cofounder?: boolean;   // co-founder badge
  premium_since?: string | null;
  created_at: string;
  updated_at: string;
};

export type GuildRow = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  season_year: number;
  draft_format: Database["public"]["Enums"]["draft_format"];
  max_roster_size: number;
  scoring_config: ScoringConfig;
  bench_size?: number;              // roster = months left in season + bench_size (default 3)
  vault_budget?: number;            // Vault Bucks per critic per season (default 100)
  owner_note?: string | null;       // the owner's message on guild Home
  talent_enabled?: boolean;         // draft actors + directors
  auto_fill?: boolean;              // fill empty starting spots by buzz (off by default for new leagues)
  dynasty?: boolean;               // actors and directors carry over season to season; rookie draft
  razzie_enabled?: boolean;         // last place gets the Razzie
  trade_bucks?: boolean;            // Vault Bucks can be part of trades
  is_simulation?: boolean;          // admin season-simulator sandbox
  sim_date?: string | null;         // a simulation guild's own calendar date
  actor_slots?: number;             // actor slots that score each month (default 1)
  director_slots?: number;          // director slots each month (default 1)
  actor_picks?: number;             // actors each critic drafts (default 3)
  director_picks?: number;          // directors each critic drafts (default 3)
  max_starters_per_month?: number;  // default 2 (DEFAULT_MAX_STARTERS)
  invite_code: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type GuildCriticRow = {
  guild_id: string;
  critic_id: string;
  team_name?: string | null;
  role: Database["public"]["Enums"]["guild_critic_role"];
  joined_at: string;
};

export type DraftRow = {
  id: string;
  guild_id: string;
  season_year: number;
  format: Database["public"]["Enums"]["draft_format"];
  status: Database["public"]["Enums"]["draft_status"];
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  draft_order: string[];      // ordered array of critic_ids
  rounds: number;
  time_per_pick_seconds: number;
  draftable_type: Database["public"]["Enums"]["draftable_type"];
  created_at: string;
};

export type DraftPickRow = {
  id: string;
  draft_id: string;
  round: number;
  pick_number: number;        // overall pick number
  critic_id: string;
  movie_id: string | null;    // a movie pick, or…
  person_id?: string | null;  // …a talent pick (actor/director)
  talent_role?: "actor" | "director" | null;
  picked_at: string;
};

export type RosterRow = {
  id: string;
  guild_id: string;
  critic_id: string;
  season_year: number;
  created_at: string;
};

export type RosterMovieRow = {
  roster_id: string;
  movie_id: string;
  acquired_via: "draft" | "waiver" | "trade";
  added_at: string;
  is_starter?: boolean | null;   // null = not chosen (auto-fill leagues pick by buzz); frozen at release
  future?: boolean;              // dynasty: a next-season movie held in a bench spot (scores only in its own season)
  banked_at?: string | null;     // done scoring: kept for history/playoffs, no longer takes a roster spot
  post_production?: boolean;     // delayed out of the season: kept, but doesn't take a roster spot
};

export type MovieWindowStatsRow = {
  movie_id: string;
  box_office_usd: number | null;
  budget_usd: number | null;
  rt_score: number | null;
  meta_score: number | null;
  imdb_rating: number | null;
  audience_score: number | null;
  captured_at: string;
};

export type MovieAwardsRow = {
  movie_id: string;
  globe_wins: number;
  oscar_nominations: number;
  oscar_wins: number;
  best_picture_win: boolean;
  manual: boolean;
  updated_at: string;
};

export type PersonRow = {
  id: string;
  tmdb_id: number;
  name: string;
  profile_url: string | null;
  popularity: number;
  updated_at: string;
  career_checked_at?: string | null; // when their whole TMDB filmography was loaded
  career_movies?: number | null; // notable movies they led or directed
};

export type MovieCreditRow = {
  movie_id: string;
  person_id: string;
  role: "actor" | "director";
  billing: number;
};

export type RosterPersonRow = {
  roster_id: string;
  person_id: string;
  role: "actor" | "director";
  acquired_via: string;
  added_at: string;
  banked_at?: string | null;
};

export type TalentStartRow = {
  roster_id: string;
  month: number;
  role: "actor" | "director";
  person_id: string;
};

export type GuildActivityRow = {
  id: string;
  guild_id: string;
  actor_id: string | null;
  kind: string;
  message: string;
  created_at: string;
};

export type VaultBidRow = {
  id: string;
  guild_id: string;
  season_year: number;
  critic_id: string;
  add_movie_id: string | null;
  drop_movie_id: string | null;
  add_person_id?: string | null;
  add_role?: "actor" | "director" | null;
  drop_person_id?: string | null;
  amount: number;
  status: "pending" | "won" | "lost" | "cancelled" | "invalid";
  created_at: string;
  processed_at: string | null;
};

export type PlayoffMatchupRow = {
  id: string;
  guild_id: string;
  season_year: number;
  round: "semifinal" | "final" | "razzie";
  slot: number;
  critic_a_id: string;
  critic_b_id: string | null;
  critic_c_id?: string | null;   // three-way Oscar final
  seed_a: number;
  seed_b: number | null;
  seed_c?: number | null;
  score_a: number | null;
  score_b: number | null;
  score_c?: number | null;
  winner_id: string | null;
  is_final: boolean;
  created_at: string;
};

export type TradeRow = {
  id: string;
  guild_id: string;
  season_year: number;
  proposer_id: string;
  recipient_id: string;
  status: "proposed" | "accepted" | "declined" | "cancelled" | "vetoed" | "completed" | "failed";
  note: string | null;
  created_at: string;
  accepted_at: string | null;
  resolved_at: string | null;
  fail_reason: string | null;
  bucks_from_proposer?: number;
  bucks_from_recipient?: number;
};

export type TradeItemRow = {
  id: string;
  trade_id: string;
  movie_id: string | null;
  person_id: string | null;
  talent_role: "actor" | "director" | null;
  from_critic_id: string;
  drop_on_accept: boolean;
};

export type MovieRow = {
  id: string;
  title: string;
  release_year: number | null;
  release_date: string | null;
  tmdb_id: number | null;
  imdb_id: string | null;
  poster_url: string | null;
  backdrop_url: string | null;
  trailer_url: string | null;
  overview: string | null;
  genres: string[];
  runtime_minutes: number | null;
  popularity: number;            // TMDB popularity, used to order the draft pool
  us_release?: "wide" | "limited" | "none" | null;
  fantasy_points?: number | null; // FlicksPoints from the latest stats (null = no stats yet) // kind of US theatrical release (upcoming lists)
  release_checked_at?: string | null; // when release_date was confirmed as the US theatrical date
  credits_checked_at?: string | null; // when top-billed cast + directors were loaded
  original_language?: string | null; // ISO 639-1 from TMDB; pool keeps "en" (null until next catalog sync)
  studio?: string | null;        // lead production company from TMDB (null until next catalog sync)
  created_at: string;
  updated_at: string;
};

export type MovieStatsRow = {
  movie_id: string;
  box_office_usd: number | null;
  budget_usd: number | null;
  award_wins: number;
  award_nominations: number;
  rt_score: number | null;       // Rotten Tomatoes % (0–100)
  meta_score: number | null;     // Metacritic (0–100)
  imdb_rating: number | null;    // IMDb (0–10)
  audience_score: number | null; // RT audience score (0–100)
  updated_at: string;
};

/** Stats frozen at the start of a month (period_start = YYYY-MM-01). */
export type MovieStatsSnapshotRow = {
  movie_id: string;
  period_start: string;
  box_office_usd: number | null;
  award_wins: number;
  award_nominations: number;
  rt_score: number | null;
  meta_score: number | null;
  imdb_rating: number | null;
  audience_score: number | null;
  captured_at: string;
};

export type MatchupRow = {
  id: string;
  guild_id: string;
  season_year: number;
  month: number;              // 1–12
  critic_a_id: string;
  critic_b_id: string;
  winner_id: string | null;
  is_bye: boolean;
  is_final: boolean;          // month scored and locked (a tie has is_final && winner_id null)
  created_at: string;
};

export type MatchupScoreRow = {
  matchup_id: string;
  critic_id: string;
  total_score: number;
  box_office_score: number;
  awards_score: number;
  ratings_score: number;
  breakdown: Json;            // per-movie breakdown
  calculated_at: string;
};

export type InvitationRow = {
  id: string;
  guild_id: string;
  invited_email: string;
  invited_by: string;         // profile_id
  invited_name: string | null;
  token: string;              // unique uuid for the invite link
  status: Database["public"]["Enums"]["invitation_status"];
  expires_at: string;
  created_at: string;
};

// ── Scoring config ───────────────────────────────────────────────────────────

export type ScoringConfig = {
  /** Season 2.0 on/off switches set by the commissioner (see src/utils/scoring-rules.ts). */
  rules?: { categories?: Record<string, boolean>; bonuses?: Record<string, boolean> };
  box_office_weight: number;  // 0–1, all weights should sum to 1
  awards_weight: number;
  ratings_weight: number;
  box_office_scale: number;   // divisor to normalize box office into points
  award_points_per_win: number;
  award_points_per_nom: number;
};

// Simple, round-number rules (see /how-to-play):
//   box office: 1 pt per $10M · reviews: avg score out of 10 (once) · awards: ½ pt per win
export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  box_office_weight: 1,
  awards_weight: 1,
  ratings_weight: 1,
  box_office_scale: 10_000_000,
  award_points_per_win: 0.5,
  award_points_per_nom: 0,
};

export type RatingRole = "movie" | "actor" | "director" | "soundtrack";

export type RatingRow = {
  id: string;
  user_id: string;
  movie_id: string;
  role: RatingRole;
  person_id: string | null;
  score: number; // 1.0–10.0, one decimal
  review: string | null;
  watched_earlier: boolean; // movie ratings: seen before this year, so not in Wrapped
  created_at: string;
  updated_at: string;
};

export type RatingReactionRow = {
  rating_id: string;
  user_id: string;
  value: number; // 1 like, -1 dislike
  created_at: string;
};

export type RatingCommentRow = {
  id: string;
  rating_id: string;
  user_id: string;
  body: string;
  created_at: string;
};

export type ArcadeResultRow = {
  id: string;
  user_id: string;
  game: "monthly_practice" | "goat_daily" | "quiz_daily";
  round_key: string;
  score: number;
  max_score: number | null;
  accuracy: number | null;
  picks: Json | null;
  created_at: string;
};

export type FeedbackRow = {
  id: string;
  user_id: string | null;
  kind: "question" | "bug" | "idea" | "other";
  message: string;
  email: string | null;
  page: string | null;
  created_at: string;
};

export type FollowRow = {
  follower_id: string;
  followee_id: string;
  created_at: string;
};

export type ChallengePoolRow = {
  month: string; // "YYYY-MM"
  item_key: string;
  kind: "movie" | "actor" | "director";
  movie_id: string | null;
  person_id: string | null;
  salary: number;
  popularity: number;
  points: number;
  created_at: string;
};

export type ChallengeEntryRow = {
  id: string;
  month: string;
  user_id: string;
  picks: Json;
  salary_used: number;
  points: number;
  rank: number | null;
  created_at: string;
  updated_at: string;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  kind: string; // release | rate_reminder | follow | lineup | champion | ...
  title: string;
  body: string | null;
  href: string | null;
  dedupe_key: string | null;
  read_at: string | null;
  created_at: string;
};

export type AwardResultRow = {
  id: string;
  season_year: number;
  show: "globes" | "oscars";
  category: string;
  tier: "major" | "craft" | "picture";
  movie_id: string;
  person_id: string | null;
  won: boolean;
  created_at: string;
};

export type UserListRow = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
};

export type UserListItemRow = {
  list_id: string;
  movie_id: string;
  position: number;
  note: string | null;
  added_at: string;
};

export type OscarBallotRow = {
  user_id: string;
  season_year: number;
  category: string;
  result_id: string;
  updated_at: string;
};

export type GuildMessageRow = {
  id: string;
  guild_id: string;
  user_id: string;
  body: string;
  created_at: string;
};
