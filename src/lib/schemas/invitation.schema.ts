import { z } from "zod";

export const inviteCriticSchema = z.object({
  guild_id: z.string().uuid("Invalid guild ID"),
  invited_email: z.string().email("Enter a valid email address"),
  invited_name: z.string().max(80).optional(),
  captcha_token: z.string().min(1, "Please complete the CAPTCHA"),
});

export type InviteCriticInput = z.infer<typeof inviteCriticSchema>;
