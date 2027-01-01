"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createGuildSchema, type CreateGuildFormValues } from "@/lib/schemas/guild.schema";
import { currentSeasonYear } from "@/utils/season";

interface GuildFormProps {
  onSubmit: (values: CreateGuildFormValues) => Promise<void>;
  loading?: boolean;
}

export function GuildForm({ onSubmit, loading }: GuildFormProps) {
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<CreateGuildFormValues>({
    resolver: zodResolver(createGuildSchema),
    defaultValues: {
      season_year: currentSeasonYear(),
      draft_format: "snake",
      max_roster_size: 10,
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="name">Guild Name *</Label>
        <Input id="name" placeholder="The Reel Critics" {...register("name")} />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Input id="description" placeholder="A short description…" {...register("description")} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Draft Format</Label>
          <Select defaultValue="snake" onValueChange={(v) => setValue("draft_format", v as CreateGuildFormValues["draft_format"])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="snake">Snake (order reverses each round) · Recommended</SelectItem>
              <SelectItem value="linear">Linear (same order every round)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="max_roster_size">Roster Size</Label>
          <Input id="max_roster_size" type="number" min={4} max={20} {...register("max_roster_size", { valueAsNumber: true })} />
          {errors.max_roster_size && <p className="text-xs text-destructive">{errors.max_roster_size.message}</p>}
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Creating…" : "Create Guild"}
      </Button>
    </form>
  );
}
