import { z } from "zod";
import { currentSeasonYear } from "@/utils/season";

// Base schema — used by the client form; use z.number() (not coerce) so react-hook-form's
// Resolver infers number input types, not unknown.
export const createGuildSchema = z.object({
  name: z.string().min(3, "Name must be at least 3 characters").max(60),
  description: z.string().max(200).optional(),
  season_year: z.number().int().min(2024).max(2030),
  draft_format: z.enum(["snake", "linear", "auction"]),
  max_roster_size: z.number().int().min(4).max(20),
});

// API schema — extends base with server-side defaults for optional fields.
export const createGuildApiSchema = createGuildSchema.extend({
  season_year: z.coerce.number().int().min(2024).max(2030).default(currentSeasonYear()),
  draft_format: z.enum(["snake", "linear", "auction"]).default("snake"),
  max_roster_size: z.coerce.number().int().min(4).max(20).default(10),
});

export type CreateGuildFormValues = z.infer<typeof createGuildSchema>;

// ── Update guild ──────────────────────────────────────────────────────────────

/** Partial edits from Guild Settings: name/description, or the draft type. Roster size comes from bench spots. */
export const updateGuildSchema = z.object({
  name: z.string().min(3, "Name must be at least 3 characters").max(60).optional(),
  description: z.string().max(200).optional(),
  draft_format: z.enum(["snake", "linear"]).optional(),
});

export type UpdateGuildFormValues = z.infer<typeof updateGuildSchema>;

// ── Create draft ──────────────────────────────────────────────────────────────

export const createDraftSchema = z.object({
  // Rounds are set automatically: months left in the season + bench spots.
  scheduled_at: z
    .string()
    .min(1, "Pick a draft date and time")
    .refine((v) => !isNaN(new Date(v).getTime()), "Pick a valid date and time")
    .refine((v) => new Date(v).getTime() > Date.now() - 60_000, "Pick a time in the future"),
  time_per_pick_seconds: z.number().int().min(30).max(300),
  randomize_order: z.boolean(),
});

export type CreateDraftFormValues = z.infer<typeof createDraftSchema>;
