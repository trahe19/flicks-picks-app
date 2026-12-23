"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Profile } from "@/types";

const schema = z.object({
  display_name: z.string().max(50).optional(),
  bio: z.string().max(200).optional(),
  favorite_genre: z.string().max(50).optional(),
});

type FormValues = z.infer<typeof schema>;

interface ProfileFormProps {
  profile: Profile;
  /** Your username: a blank name falls back to it. */
  username?: string | null;
  onSubmit: (values: FormValues) => Promise<void>;
}

export function ProfileForm({ profile, username, onSubmit }: ProfileFormProps) {
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      // A name that's just your username means you left it blank.
      display_name: username && profile.display_name === username ? "" : profile.display_name,
      bio: profile.bio ?? "",
      favorite_genre: profile.favorite_genre ?? "",
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="display_name">Name <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <Input id="display_name" placeholder={username ? `Leave blank to go by @${username}` : "Your name"} {...register("display_name")} />
        {errors.display_name && <p className="text-xs text-destructive">{errors.display_name.message}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="bio">Bio</Label>
        <Input id="bio" placeholder="Tell the guild who you are…" {...register("bio")} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="favorite_genre">Favorite Genre</Label>
        <Input id="favorite_genre" placeholder="Drama, Horror, Sci-Fi…" {...register("favorite_genre")} />
      </div>

      <Button type="submit" disabled={isSubmitting || !isDirty} className="w-full">
        {isSubmitting ? "Saving…" : "Save Changes"}
      </Button>
    </form>
  );
}
